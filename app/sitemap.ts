import type { MetadataRoute } from "next";

import { absoluteUrl } from "@/lib/config";
import { getAllGames, isGameIndexable } from "@/lib/games";
import { getAllGuideArticles } from "@/lib/guide/articles";
import { getAllReviews } from "@/lib/review/reviews";

// Regenerate at runtime so the sitemap self-heals even if the build-time
// database connection failed (otherwise it would ship with zero game URLs).
export const revalidate = 86400;

function safeDate(value: string | null | undefined, fallback: Date): Date {
  if (!value) return fallback;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  const staticPages = [
    { path: "/", priority: 1.0, freq: "daily" as const },
    { path: "/archive", priority: 0.8, freq: "daily" as const },
    { path: "/review", priority: 0.8, freq: "daily" as const },
    { path: "/collections", priority: 0.85, freq: "daily" as const },
    { path: "/sites", priority: 0.8, freq: "weekly" as const },
    { path: "/download", priority: 0.75, freq: "weekly" as const },
    { path: "/guide", priority: 0.75, freq: "weekly" as const },
    { path: "/about", priority: 0.3, freq: "monthly" as const },
    { path: "/contact", priority: 0.3, freq: "monthly" as const },
    { path: "/privacy", priority: 0.3, freq: "monthly" as const },
    { path: "/terms", priority: 0.3, freq: "monthly" as const },
  ];

  // 2026-10-31 恢复全量作品页：站点定位从「攻略站」改为「作品资料库」后，
  // 作品页就是它唯一的内容资产，不进 sitemap 等于没有承接入口。
  // 单文件上限 50,000 条，当前 4,784 条远未触顶，不需要分片。
  //
  // lastModified 优先用 AI 介绍的生成时间：每天增量生成，
  // 这样 sitemap 每天都有一小批页面刷新，是给爬虫的「站点在更新」信号。
  const games = (await getAllGames()).filter(isGameIndexable);
  const sortedGames = [...games].sort((a, b) => {
    const aHasAi = a.aiGeneratedAt ? 1 : 0;
    const bHasAi = b.aiGeneratedAt ? 1 : 0;
    if (aHasAi !== bHasAi) return bHasAi - aHasAi;
    const aTime = safeDate(a.aiGeneratedAt ?? a.updatedAt, new Date(0)).getTime();
    const bTime = safeDate(b.aiGeneratedAt ?? b.updatedAt, new Date(0)).getTime();
    return bTime - aTime;
  });
  const gameEntries: MetadataRoute.Sitemap = sortedGames.map((game) => {
    const stamp = game.aiGeneratedAt ?? game.updatedAt;
    return {
      url: absoluteUrl(`/${game.slug}`),
      lastModified: safeDate(stamp, now),
      changeFrequency: "monthly" as const,
      priority: game.aiGeneratedAt ? 0.65 : 0.55,
    };
  });

  const reviews = await getAllReviews();
  const reviewEntries: MetadataRoute.Sitemap = reviews.map((review) => ({
    url: absoluteUrl(`/review/${review.slug}`),
    lastModified: safeDate(review.updatedAt, now),
    changeFrequency: "monthly" as const,
    priority: 0.7,
  }));

  const guideArticles = await getAllGuideArticles();
  const guideEntries: MetadataRoute.Sitemap = guideArticles.map((article) => ({
    url: absoluteUrl(`/guide/${article.slug}`),
    lastModified: safeDate(article.updatedAt, now),
    changeFrequency: "monthly" as const,
    priority: 0.75,
  }));

  return [
    ...staticPages.map((page) => ({
      url: absoluteUrl(page.path),
      lastModified: now,
      changeFrequency: page.freq,
      priority: page.priority,
    })),
    ...guideEntries,
    ...reviewEntries,
    ...gameEntries,
  ];
}
