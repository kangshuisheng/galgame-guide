import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { NextResponse } from "next/server";

import { siteConfig } from "@/lib/config";
import { db } from "@/lib/db";
import { invalidateGamesCache } from "@/lib/games";
import { submitUrls } from "@/lib/indexnow.mjs";
import { isCronAuthorized } from "@/lib/intro/cron.mjs";
import { runReviewGeneration } from "@/lib/review/generator.mjs";
import { invalidateReviewsCache } from "@/lib/review/reviews";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestHeaders = await headers();
  const authorization = requestHeaders.get("authorization");
  const userAgent = requestHeaders.get("user-agent");

  if (!isCronAuthorized(authorization, userAgent)) {
    console.error("[Cron] Unauthorized access attempt on generate-review.");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startedAt = Date.now();
  const searchParams = new URL(request.url).searchParams;
  const dryRun = searchParams.get("dry_run") === "1";
  const limitParam = Number(searchParams.get("limit") ?? "2");
  const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 5) : 2;

  try {
    const stats = await runReviewGeneration({
      db,
      limit,
      dryRun,
      log: (message) => console.log(message),
    });

    if (!dryRun && stats.written > 0) {
      invalidateReviewsCache();
      invalidateGamesCache();
      revalidatePath("/");
      revalidatePath("/review");
      revalidatePath("/sitemap.xml");
      const notifyPaths: string[] = [];
      for (const item of stats.writtenReviews) {
        revalidatePath(`/review/${item.slug}`);
        notifyPaths.push(`/review/${item.slug}`);
        if (item.guideSlug) {
          revalidatePath(`/${item.guideSlug}`);
          notifyPaths.push(`/${item.guideSlug}`);
        }
      }
      await submitUrls({
        siteUrl: siteConfig.siteUrl,
        key: siteConfig.indexNowKey,
        paths: notifyPaths,
        log: (message) => console.log(message),
      });
    }

    const durationMs = Date.now() - startedAt;
    console.log("[Cron] generate-review done:", { ...stats, durationMs });
    return NextResponse.json({
      ok: true,
      ...stats,
      durationMs,
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("[Cron] generate-review failed:", message);
    return NextResponse.json(
      { ok: false, message, durationMs: Date.now() - startedAt },
      { status: 502 },
    );
  }
}
