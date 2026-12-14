// 部署平台会提供生产域名（VERCEL_PROJECT_PRODUCTION_URL）与本次部署域名（VERCEL_URL）。
// 没有显式配置时用它们兜底，避免构建产物里出现 http://localhost:3000 的 canonical / sitemap / robots。
import { INDEXNOW_KEY } from "@/lib/indexnow.mjs";

const vercelHost =
  process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL ?? "";
const defaultSiteUrl = vercelHost
  ? `https://${vercelHost}`
  : process.env.NODE_ENV === "production"
    ? "https://sskche.com"
    : "http://localhost:3000";

const stripTrailingSlash = (value: string) => value.replace(/\/+$/, "");

const DEFAULT_PORTAL_URL = "https://krzacg.net";
const BLOCKED_PORTAL_HOSTS = ["krzacg.com", "krzacg.cc"];

/**
 * 统一走中性白手套发布页（krzacg.net）中转，防止陈旧环境变量把主站 NSFW 域名带回前端或 /go 解析。
 */
const resolvePortalUrl = (raw?: string): string => {
  const candidate = stripTrailingSlash((raw ?? "").trim());
  if (!candidate) return DEFAULT_PORTAL_URL;
  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase();
    if (
      parsed.protocol !== "https:" ||
      BLOCKED_PORTAL_HOSTS.some((b) => host === b || host.endsWith(`.${b}`))
    ) {
      return DEFAULT_PORTAL_URL;
    }
    return stripTrailingSlash(parsed.origin);
  } catch {
    return DEFAULT_PORTAL_URL;
  }
};

/**
 * 绅士快车的站点品牌。
 *
 * 一个项目只保留一套对外品牌：绅士快车（SSKChe · Galgame Guide）。
 * 「资料库」和「快车评测」是同一品牌下的两个模块，共用纸页视觉与导航。
 */
export const reviewBrand = {
  name: "快车评测",
  english: "SSKCHE REVIEW",
  tagline: "先替你查清口碑与亮点，再告诉你值不值得玩。",
  description:
    "绅士快车的 Galgame 与视觉小说推荐评测栏目：不写攻略，只给结论，按剧情、角色、音乐、美术、系统五个维度打分。",
  editorialTeam: "绅士快车编辑部",
} as const;

export const siteConfig = {
  name: "绅士快车",
  englishName: "SSKChe · Galgame Guide",
  tagline: "先替你查清楚，再告诉你值不值得玩。",
  description:
    "绅士快车收录全年龄安全整理的 Galgame 与视觉小说资料，支持按作品名、题材、平台与语言检索；下设作品资料库、快车评测与新手排障指南。",
  siteUrl: stripTrailingSlash(
    process.env.NEXT_PUBLIC_SITE_URL ?? defaultSiteUrl
  ),
  mainSiteUrl: resolvePortalUrl(
    process.env.NEXT_PUBLIC_PORTAL_URL ?? process.env.NEXT_PUBLIC_MAIN_SITE_URL
  ),
  // 主站已删除 /api/posts/hot-feed；公开契约暂无 posts 端点，过渡期用 latest。
  sourceApiUrl: stripTrailingSlash(
    process.env.CONTENT_SOURCE_API_URL ??
      "https://service.krzacg.com/api/posts/latest"
  ),
  cronSecret: process.env.CRON_SECRET ?? "",
  // IndexNow 归属校验 key。定义在 lib/indexnow.mjs（脚本和站点共用同一份）。
  indexNowKey: process.env.INDEXNOW_KEY ?? INDEXNOW_KEY,
};

export const siteHost = (() => {
  try {
    return new URL(siteConfig.siteUrl).host;
  } catch {
    return "sskche.com";
  }
})();

export const absoluteUrl = (pathname: string) =>
  new URL(pathname, siteConfig.siteUrl).toString();

/**
 * Umami 自建统计（umami.krzacg.com）。
 *
 * 卫星站在 Umami 里是独立的 website，ID 和主站不同，两边数据不要混。
 * 只用来回答一个问题：作品页的主按钮到底有没有人点。
 */
export const analytics = {
  // 同源路径，由 next.config.ts 的 rewrites 代理到 umami.krzacg.com。
  // 直接在 HTML 里写 umami.krzacg.com 等于每页都暴露一次主站域名家族。
  scriptSrc: process.env.NEXT_PUBLIC_UMAMI_SRC ?? "/stats/script.js",
  websiteId:
    process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID ??
    "e81c63f4-11b4-4e43-b1d6-781b96664946",
};

/**
 * 站内出站跳转路径。主站域名不写进 HTML，原因见 app/go/route.ts。
 */
export const buildGoPath = (to: string) => `/go?to=${encodeURIComponent(to)}`;

export const buildMainSiteFriendUrl = () => {
  return `${siteConfig.mainSiteUrl}/#from=guide`;
};

/**
 * 作品页的主行动链接：通过中性地址发布页（krzacg.net）的纯前端 Hash 深链中继（#p=<sourceId>&from=guide）
 * 承接，用户先落地 krzacg.net（防走丢且全站零主站域名暴露），点击线路 A/B 后再直达对应作品详情页。
 */
export const buildMainSiteGameUrl = (sourceId: string) => {
  if (!sourceId) return buildMainSiteFriendUrl();
  return `${siteConfig.mainSiteUrl}/#p=${encodeURIComponent(sourceId)}&from=guide`;
};
