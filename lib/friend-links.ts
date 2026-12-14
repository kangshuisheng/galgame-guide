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

// 严格隔离：页脚相关站点禁止渲染任何 KrzACG 域名（含 krzacg.net 发布页）与影视旧域。
export const BLOCKED_FRIEND_HOSTS = [
  "krzvv.com",
  "krzacg.com",
  "krzacg.cc",
  "krzacg.net",
] as const;

export function isAllowedSfwFriendLink(_name: string, url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return !BLOCKED_FRIEND_HOSTS.some(
      (blocked) => host === blocked || host.endsWith(`.${blocked}`),
    );
  } catch {
    return false;
  }
}

export const getFriendLinks = cache(
  async (): Promise<{ heading: string; links: FriendLink[] }> => {
    const safeFallbackLinks = FRIEND_LINKS.filter((item) =>
      isAllowedSfwFriendLink(item.name, item.url),
    );
    const fallback = { heading: FRIEND_LINKS_HEADING, links: safeFallbackLinks };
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
            return isAllowedSfwFriendLink(item.name, item.url);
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
