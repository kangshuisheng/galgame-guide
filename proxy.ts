import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { goneSlugs } from "@/lib/generated-gone-slugs";
import { slugRedirects } from "@/lib/generated-redirects";
import { isDirtyArchiveSlug, isHardNsfwSlug } from "@/lib/sfw-guard.mjs";

const RESERVED_TOP_LEVEL = new Set([
  "archive",
  "review",
  "guide",
  "about",
  "contact",
  "privacy",
  "terms",
  "sitemap.xml",
]);

const GONE_HEADERS = {
  "Cache-Control": "public, max-age=86400",
  "X-Robots-Tag": "noindex",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "SAMEORIGIN",
} as const;

export const config = {
  matcher: ["/((?!api|_next|static|go|favicon.ico|robots.txt|indexnow-key.txt).*)"],
};

const ALLOWED_SEARCH_BOTS =
  /(bingbot|googlebot|yandex|oai-searchbot|chatgpt-user|perplexitybot|perplexity-user|claude-searchbot|claude-user|duckduckbot|applebot(?!-extended)|baiduspider|sogou)/i;

const BLOCKED_SCRAPER_UA =
  /(ahrefsbot|semrushbot|mj12bot|dotbot|blexbot|bytespider|petalbot|dataforseobot|megaindex|meta-externalagent|meta-webindexer|gptbot|claudebot|ccbot|google-extended|applebot-extended|amazonbot|sqlmap|nuclei|nikto|nmap|masscan|zgrab|wpscan|burpsuite|acunetix|nessus|scrapy|python-requests|python-urllib|httpx|aiohttp|curl\/|wget\/|go-http-client|headlesschrome|playwright|puppeteer|phantomjs)/i;

const HONEYPOT_HEADERS = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "SAMEORIGIN",
} as const;

function isLocalHealthcheck(request: NextRequest): boolean {
  const host = (request.headers.get("host") ?? "").toLowerCase();
  const isLoopback = host.startsWith("127.0.0.1") || host.startsWith("localhost");
  if (!isLoopback) return false;
  return !request.headers.get("cf-connecting-ip") && !request.headers.get("x-forwarded-for");
}

function withSecurityHeaders(res: NextResponse): NextResponse {
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("X-Frame-Options", "SAMEORIGIN");
  return res;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === "/hp" || pathname.startsWith("/hp/")) {
    return new NextResponse("Forbidden", {
      status: 403,
      headers: HONEYPOT_HEADERS,
    });
  }

  const ua = request.headers.get("user-agent") ?? "";
  if (!isLocalHealthcheck(request)) {
    if (!ua.trim() || (!ALLOWED_SEARCH_BOTS.test(ua) && BLOCKED_SCRAPER_UA.test(ua))) {
      return new NextResponse("Forbidden", {
        status: 403,
        headers: HONEYPOT_HEADERS,
      });
    }
  }

  // Only handle top-level slugs like /some-slug, not nested paths.
  if (pathname.split("/").length > 2) {
    return withSecurityHeaders(NextResponse.next());
  }

  const slug = pathname.slice(1);
  if (!slug) return withSecurityHeaders(NextResponse.next());

  if (!RESERVED_TOP_LEVEL.has(slug)) {
    if (goneSlugs.has(slug) || isHardNsfwSlug(slug) || isDirtyArchiveSlug(slug)) {
      return new NextResponse("410 Gone", {
        status: 410,
        headers: GONE_HEADERS,
      });
    }
  }

  const target = slugRedirects[slug];
  if (!target) return withSecurityHeaders(NextResponse.next());

  const url = request.nextUrl.clone();
  url.pathname = `/${target}`;
  return withSecurityHeaders(NextResponse.redirect(url, 301));
}
