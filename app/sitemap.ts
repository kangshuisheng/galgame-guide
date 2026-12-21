import type { MetadataRoute } from "next";

import { absoluteUrl } from "@/lib/config";
import { getAllGuideArticles } from "@/lib/guide/articles";
import { getAllReviews } from "@/lib/review/reviews";

// 运行时生成，避免构建期数据库连接失败导致 sitemap 为空。
// 2026-12-21 起只包含可索引页面（静态页 + guide + review），不含作品档案页。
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
    { path: "/guide", priority: 0.75, freq: "weekly" as const },
    { path: "/about", priority: 0.3, freq: "monthly" as const },
    { path: "/contact", priority: 0.3, freq: "monthly" as const },
    { path: "/privacy", priority: 0.3, freq: "monthly" as const },
    { path: "/terms", priority: 0.3, freq: "monthly" as const },
  ];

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
      // 静态页没有真实内容更新时间；不写 lastModified，避免每天变动的
      // 时间戳被当成「站点在更新」的操纵信号（2026-12-21 索引质量整改）。
      changeFrequency: page.freq,
      priority: page.priority,
    })),
    ...guideEntries,
    ...reviewEntries,
  ];
}
