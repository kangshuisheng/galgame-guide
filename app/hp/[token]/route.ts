import { NextResponse } from "next/server";

const HONEYPOT_HEADERS = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
} as const;

export function GET() {
  return new NextResponse("Forbidden", {
    status: 403,
    headers: HONEYPOT_HEADERS,
  });
}

export function HEAD() {
  return new NextResponse(null, {
    status: 403,
    headers: HONEYPOT_HEADERS,
  });
}
