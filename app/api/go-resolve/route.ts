import { NextResponse } from "next/server";

import { resolveCollectionSourceSlug } from "@/lib/collections";
import {
  buildMainSiteCollectionUrl,
  buildMainSiteFriendUrl,
  buildMainSiteGameUrl,
} from "@/lib/config";

export const dynamic = "force-dynamic";

const OBJECT_ID = /^[a-f0-9]{24}$/i;

const NOINDEX_HEADERS = {
  "X-Robots-Tag": "noindex, nofollow",
  "Cache-Control": "no-store, max-age=0",
  "Referrer-Policy": "no-referrer",
} as const;

export async function POST(request: Request) {
  let body: { to?: unknown; collection?: unknown } = {};
  try {
    body = (await request.json()) as { to?: unknown; collection?: unknown };
  } catch {
    return NextResponse.json(
      { error: "invalid body" },
      { status: 400, headers: NOINDEX_HEADERS },
    );
  }

  const to = typeof body.to === "string" ? body.to.trim() : "";
  const collection = typeof body.collection === "string" ? body.collection.trim() : "";

  let target: string | null = null;
  if (collection) {
    const sourceSlug = resolveCollectionSourceSlug(collection);
    if (sourceSlug) target = buildMainSiteCollectionUrl(sourceSlug);
  } else if (to === "site") {
    target = buildMainSiteFriendUrl();
  } else if (OBJECT_ID.test(to)) {
    target = buildMainSiteGameUrl(to);
  }

  if (!target) {
    return NextResponse.json(
      { error: "invalid target" },
      { status: 400, headers: NOINDEX_HEADERS },
    );
  }

  return NextResponse.json({ url: target }, { status: 200, headers: NOINDEX_HEADERS });
}
