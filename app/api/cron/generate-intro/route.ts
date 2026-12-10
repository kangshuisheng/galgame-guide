import { headers } from "next/headers";

import { runIntroCron } from "@/lib/intro/cron.mjs";

export const maxDuration = 600;
export const dynamic = "force-dynamic";

/**
 * 作品中性简介生成入口。
 * 支持 `?provider=cloudflare|zenmux|groq|openrouter|deepseek|auto-free|auto`。
 */
export async function GET(request: Request) {
  const provider =
    new URL(request.url).searchParams.get("provider") || "cloudflare";
  return runIntroCron({
    provider,
    request,
    requestHeaders: await headers(),
  });
}
