import { headers } from "next/headers";
import { NextResponse } from "next/server";

import { siteConfig } from "@/lib/config";
import { db } from "@/lib/db";
import { isCronAuthorized } from "@/lib/intro/cron.mjs";
import { listConfiguredProviders } from "@/lib/intro/providers.mjs";

export const dynamic = "force-dynamic";

export async function GET() {
  const requestHeaders = await headers();
  const authorization = requestHeaders.get("authorization");
  const userAgent = requestHeaders.get("user-agent");

  if (!isCronAuthorized(authorization, userAgent)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [gamesRes, reviewsRes] = await Promise.all([
    db.execute(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN ai_intro IS NOT NULL AND length(ai_intro) >= 40 THEN 1 ELSE 0 END) AS ai_done,
        SUM(CASE WHEN ai_intro IS NULL THEN 1 ELSE 0 END) AS ai_null,
        SUM(CASE WHEN ai_intro = '' THEN 1 ELSE 0 END) AS ai_rejected,
        MAX(updated_at) AS latest_updated,
        MAX(ai_generated_at) AS latest_ai
      FROM games`,
    ),
    db.execute(
      `SELECT COUNT(*) AS total, MAX(updated_at) AS latest_review
       FROM reviews WHERE status = 'published'`,
    ),
  ]);

  const g = gamesRes.rows[0] ?? {};
  const r = reviewsRes.rows[0] ?? {};

  return NextResponse.json(
    {
      ok: true,
      siteUrl: siteConfig.siteUrl,
      games: {
        total: Number(g.total ?? 0),
        aiDone: Number(g.ai_done ?? 0),
        aiNull: Number(g.ai_null ?? 0),
        aiRejected: Number(g.ai_rejected ?? 0),
        latestUpdated: g.latest_updated ? String(g.latest_updated) : null,
        latestAi: g.latest_ai ? String(g.latest_ai) : null,
      },
      reviews: {
        total: Number(r.total ?? 0),
        latestReview: r.latest_review ? String(r.latest_review) : null,
      },
      configuredProviders: listConfiguredProviders(),
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex, nofollow",
      },
    },
  );
}
