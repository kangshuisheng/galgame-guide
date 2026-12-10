import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { slugRedirects } from "@/lib/generated-redirects";

export const config = {
  matcher: ["/((?!api|_next|static|go|favicon.ico|sitemap.xml|robots.txt|indexnow-key.txt).*)"],
};

const ALLOWED_SEARCH_BOTS =
  /(bingbot|googlebot|yandex|oai-searchbot|perplexitybot|duckduckbot|applebot)/i;

const BLOCKED_SCRAPER_UA =
  /(ahrefsbot|semrushbot|mj12bot|dotbot|blexbot|bytespider|petalbot|dataforseobot|megaindex|scrapy|python-requests|python-urllib|httpx|aiohttp|curl\/|wget\/|go-http-client|headlesschrome|playwright|puppeteer|phantomjs)/i;

function withSecurityHeaders(res: NextResponse): NextResponse {
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("X-Frame-Options", "SAMEORIGIN");
  return res;
}

export function proxy(request: NextRequest) {
  const ua = request.headers.get("user-agent") ?? "";
  if (ua && !ALLOWED_SEARCH_BOTS.test(ua) && BLOCKED_SCRAPER_UA.test(ua)) {
    return new NextResponse("Forbidden", {
      status: 403,
      headers: {
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  }

  const { pathname } = request.nextUrl;

  // Only handle top-level slugs like /some-slug, not nested paths.
  if (pathname.split("/").length > 2) {
    return withSecurityHeaders(NextResponse.next());
  }

  const slug = pathname.slice(1);
  if (!slug) return withSecurityHeaders(NextResponse.next());

  const target = slugRedirects[slug];
  if (!target) return withSecurityHeaders(NextResponse.next());

  const url = request.nextUrl.clone();
  url.pathname = `/${target}`;
  return withSecurityHeaders(NextResponse.redirect(url, 301));
}
