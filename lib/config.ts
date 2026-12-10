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

/**
 * 绅士快车（SSKChe）的站点品牌。
 *
 * 一个项目只保留一套对外品牌：绅士快车（SSKChe · Galgame Guide）。
 * 「资料库」和「快车评测」是同一品牌下的两个模块，共用纸页视觉与导航；
 * 不再把 review 当成独立子站，也不让两种 UI 各说各话。
 */
export const reviewBrand = {
  name: "快车评测",
  english: "SSKCHE REVIEW",
  tagline: "先替你查清口碑与亮点，再告诉你值不值得玩。",
  description:
    "绅士快车（SSKChe）Galgame 与视觉小说推荐评测栏目：不写攻略，只给结论，按剧情、角色、音乐、美术、系统五个维度打分。",
  editorialTeam: "绅士快车编辑部",
} as const;

export const siteConfig = {
  name: "绅士快车",
  englishName: "SSKChe · Galgame Guide",
  tagline: "先替你查清楚，再告诉你值不值得玩。",
  description:
    "绅士快车（SSKChe）收录 4700+ Galgame 与视觉小说资料，支持按作品名、题材、平台与语言检索；下设作品资料库、快车评测与精选合集榜。",
  siteUrl: stripTrailingSlash(
    process.env.NEXT_PUBLIC_SITE_URL ?? defaultSiteUrl
  ),
  mainSiteUrl: stripTrailingSlash(
    process.env.NEXT_PUBLIC_MAIN_SITE_URL ?? "https://www.krzacg.com"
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
  const url = new URL(siteConfig.mainSiteUrl);
  url.searchParams.set("utm_source", "guide");
  url.searchParams.set("utm_medium", "referral");
  url.searchParams.set("utm_campaign", "friend_link");
  return url.toString();
};

/**
 * 作品页的主行动链接：直接落到主站对应的帖子详情，而不是首页。
 *
 * 2026-10-31 改：此前所有作品页的「查看资源」都指向主站首页，用户从
 * Bing 搜「某作品名」进来、点按钮又回到首页要重搜一遍，等于白走一趟。
 * sourceId 就是主站帖子的 _id，实测抽样 8/8 都能打开。
 */
export const buildMainSiteGameUrl = (sourceId: string) => {
  if (!sourceId) return buildMainSiteFriendUrl();
  const url = new URL(`/post/${encodeURIComponent(sourceId)}`, siteConfig.mainSiteUrl);
  url.searchParams.set("utm_source", "guide");
  url.searchParams.set("utm_medium", "referral");
  // 和页脚友链分开计，否则两类流量在统计里完全混在一起
  url.searchParams.set("utm_campaign", "game_deeplink");
  return url.toString();
};

const encodeCollectionSlug = (slug: string) =>
  Array.from(slug)
    .map((ch) =>
      /[A-Za-z]/.test(ch)
        ? `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
        : encodeURIComponent(ch),
    )
    .join("");

export const buildMainSiteCollectionUrl = (sourceSlug: string) => {
  const url = new URL(
    `/collections/${encodeCollectionSlug(sourceSlug)}`,
    siteConfig.mainSiteUrl,
  );
  url.searchParams.set("utm_source", "guide");
  url.searchParams.set("utm_medium", "referral");
  url.searchParams.set("utm_campaign", "collection_hub");
  return url.toString();
};
