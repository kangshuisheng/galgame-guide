/**
 * 页脚相关站点读取器。
 * 优先在服务端按 1h ISR 缓存拉取受鉴权的友链配置（仅面向前端的最小白名单字段），
 * 缺失环境变量或拉取异常时自动回退到 krz-registry 生成的本地副本。
 */
import { cache } from "react";
import {
  FRIEND_LINKS,
  FRIEND_LINKS_HEADING,
  type FriendLink,
} from "@/lib/friend-links.generated";

export { FRIEND_LINKS, FRIEND_LINKS_HEADING, type FriendLink };

interface RemoteFriendLinksPayload {
  heading?: string;
  links?: Array<{
    name?: string;
    url?: string;
    description?: string;
  }>;
}

export const getFriendLinks = cache(
  async (): Promise<{ heading: string; links: FriendLink[] }> => {
    const fallback = { heading: FRIEND_LINKS_HEADING, links: FRIEND_LINKS };
    const baseUrl = process.env.FRIEND_LINKS_URL?.replace(/\/+$/, "");
    const readKey = process.env.FRIEND_LINKS_KEY;
    if (!baseUrl || !readKey) return fallback;

    try {
      const res = await fetch(`${baseUrl}/galgame-guide`, {
        headers: { "x-registry-key": readKey },
        next: { revalidate: 3600 },
        signal: AbortSignal.timeout(2500),
      });
      if (!res.ok) return fallback;
      const data = (await res.json()) as RemoteFriendLinksPayload;
      if (!Array.isArray(data?.links) || data.links.length === 0) return fallback;

      const parsed: FriendLink[] = data.links
        .filter(
          (item): item is { name: string; url: string; description?: string } => {
            if (
              typeof item?.name !== "string" ||
              item.name.length === 0 ||
              typeof item?.url !== "string" ||
              !item.url.startsWith("https://")
            ) {
              return false;
            }
            try {
              const host = new URL(item.url).hostname.toLowerCase();
              return host !== "krzvv.com" && !host.endsWith(".krzvv.com");
            } catch {
              return false;
            }
          },
        )
        .map((item) => ({
          name: item.name,
          url: item.url,
          description: typeof item.description === "string" ? item.description : "",
          adult: false,
        }));

      if (parsed.length === 0) return fallback;
      return {
        heading:
          typeof data.heading === "string" && data.heading.trim().length > 0
            ? data.heading.trim()
            : FRIEND_LINKS_HEADING,
        links: parsed,
      };
    } catch {
      return fallback;
    }
  },
);
