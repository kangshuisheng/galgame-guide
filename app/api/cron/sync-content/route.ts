import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { siteConfig } from "@/lib/config";
import { db } from "@/lib/db";
import { invalidateGamesCache } from "@/lib/games";
import { isCronAuthorized } from "@/lib/intro/cron.mjs";
import { runCatalogSync } from "@/lib/sync/engine.mjs";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

// 每天只抓最新几页就够：主站日均新增约 20–40 篇，2 页（100 条）足够覆盖，
// 也不会把函数执行时间拖长。要补历史用 `pnpm content:sync --full`。
const INCREMENTAL_MAX_PAGES = Number(process.env.CRON_SYNC_MAX_PAGES ?? 2);

export async function GET(request: Request) {
  const requestHeaders = await headers();
  const authorization = requestHeaders.get("authorization");

  if (!siteConfig.cronSecret) {
    console.error(
      "[Cron] CRON_SECRET is not configured; denying sync-content request (fail-closed)."
    );
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isCronAuthorized(authorization)) {
    console.error("[Cron] Unauthorized access attempt.");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startedAt = Date.now();
  // 带 ?dry_run=1 时只统计不写库，用于上线后验证连通性。
  const dryRun = new URL(request.url).searchParams.get("dry_run") === "1";

  try {
    const stats = await runCatalogSync({
      db,
      sourceApiUrl: siteConfig.sourceApiUrl,
      maxPages: INCREMENTAL_MAX_PAGES,
      categorySlugs: process.env.CONTENT_SYNC_CATEGORY_SLUGS ?? "game,single-player-games",
      excludeKeywords: process.env.CONTENT_SYNC_EXCLUDE_KEYWORDS ?? undefined,
      imageCdnBase: process.env.CONTENT_SYNC_IMAGE_CDN ?? undefined,
      dryRun,
      log: (message) => console.log(message),
    });

    // 数据变了就让发现面立即重建，不必等 1h 的 ISR 窗口。
    if (!dryRun) {
      invalidateGamesCache();
      revalidatePath("/");
      revalidatePath("/archive");
      revalidatePath("/sitemap.xml");

      // 作品页是 24h 的 ISR 缓存，新增/更新的帖子逐个失效。
      // 作品详情页已设为 noindex，不再向 IndexNow 推送避免制造矛盾信号。
      for (const slug of stats.changedSlugs) revalidatePath(`/${slug}`);
    }

    const durationMs = Date.now() - startedAt;
    console.log("[Cron] sync done:", { ...stats, durationMs });

    return NextResponse.json({
      ok: true,
      ...stats,
      durationMs,
      syncedAt: new Date().toISOString(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("[Cron] sync failed:", message);
    return NextResponse.json(
      { ok: false, message, durationMs: Date.now() - startedAt },
      { status: 502 }
    );
  }
}
