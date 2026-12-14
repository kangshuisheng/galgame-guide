import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { NextResponse } from "next/server";

import { siteConfig } from "@/lib/config";
import { db } from "@/lib/db";
import { invalidateGuidesCache } from "@/lib/guide/articles";
import { runGuideGeneration } from "@/lib/guide/generator.mjs";
import { submitUrls } from "@/lib/indexnow.mjs";
import { isCronAuthorized } from "@/lib/intro/cron.mjs";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestHeaders = await headers();
  const authorization = requestHeaders.get("authorization");

  if (!isCronAuthorized(authorization)) {
    console.error("[Cron] Unauthorized access attempt on generate-guide.");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startedAt = Date.now();
  const searchParams = new URL(request.url).searchParams;
  const dryRun = searchParams.get("dry_run") === "1";
  const limitParam = Number(searchParams.get("limit") ?? "1");
  const limit =
    Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 2) : 1;

  try {
    const stats = await runGuideGeneration({
      db,
      limit,
      dryRun,
      log: (message) => console.log(message),
    });

    let indexNow: {
      ok: boolean;
      submitted: number;
      status: number;
      message?: string;
    } | null = null;

    if (!dryRun && stats.written > 0) {
      invalidateGuidesCache();
      revalidatePath("/");
      revalidatePath("/guide");
      revalidatePath("/sitemap.xml");
      const guidePaths = stats.writtenGuides.map((g) => `/guide/${g.slug}`);
      for (const p of guidePaths) revalidatePath(p);
      indexNow = await submitUrls({
        siteUrl: siteConfig.siteUrl,
        key: siteConfig.indexNowKey,
        paths: ["/guide", ...guidePaths],
        log: (message) => console.log(message),
      });
    }

    const durationMs = Date.now() - startedAt;
    console.log("[Cron] generate-guide done:", { ...stats, indexNow, durationMs });
    return NextResponse.json({
      ok: true,
      ...stats,
      indexNow,
      durationMs,
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("[Cron] generate-guide failed:", message);
    return NextResponse.json(
      { ok: false, message, durationMs: Date.now() - startedAt },
      { status: 502 },
    );
  }
}
