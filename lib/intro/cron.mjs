import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { siteConfig } from "@/lib/config";
import { db } from "@/lib/db";
import { invalidateGamesCache } from "@/lib/games";
import { submitUrls } from "@/lib/indexnow.mjs";
import { runIntroGeneration } from "@/lib/intro/engine.mjs";
import {
  FREE_NON_CF_PROVIDERS,
  resolveIntroProvider,
} from "@/lib/intro/providers.mjs";

const SINGLE_PROVIDER_DEADLINE_MS = 270_000;
const MULTI_PROVIDER_DEADLINE_MS = 480_000;

export function isCronAuthorized(authorization) {
  const secret = siteConfig.cronSecret?.trim();
  if (!secret || typeof authorization !== "string") {
    return false;
  }
  const expected = `Bearer ${secret}`;
  const left = crypto.createHash("sha256").update(authorization).digest();
  const right = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(left, right);
}

async function revalidateAndNotify(writtenSlugs) {
  invalidateGamesCache();
  revalidatePath("/");
  revalidatePath("/archive");
  revalidatePath("/sitemap.xml");
  for (const slug of writtenSlugs) revalidatePath(`/${slug}`);
  await submitUrls({
    siteUrl: siteConfig.siteUrl,
    key: siteConfig.indexNowKey,
    paths: writtenSlugs.map((slug) => `/${slug}`),
    log: (message) => console.log(message),
  });
}

export async function runIntroCron({ provider, request, requestHeaders }) {
  const authorization = requestHeaders.get("authorization");
  if (!siteConfig.cronSecret) {
    console.error("[Cron] CRON_SECRET is not configured; denying request (fail-closed).");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isCronAuthorized(authorization)) {
    console.error("[Cron] Unauthorized access attempt.");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startedAt = Date.now();
  const searchParams = new URL(request.url).searchParams;
  const dryRun = searchParams.get("dry_run") === "1";
  const limitParam = Number(searchParams.get("limit") ?? "");
  const hasExplicitLimit = Number.isFinite(limitParam) && limitParam > 0;
  const requested = String(provider || "cloudflare").trim().toLowerCase();

  if (requested === "auto-free" || requested === "auto") {
    const order =
      requested === "auto"
        ? [...FREE_NON_CF_PROVIDERS, "cloudflare"]
        : FREE_NON_CF_PROVIDERS;
    const deadlineAt = startedAt + MULTI_PROVIDER_DEADLINE_MS;
    const providerResults = [];
    const writtenSlugs = [];
    let remainingTotal = hasExplicitLimit ? limitParam : Infinity;
    let totalPicked = 0;
    let totalWritten = 0;
    let totalRejected = 0;
    let totalFailed = 0;

    for (const name of order) {
      if (Date.now() >= deadlineAt || remainingTotal <= 0) break;
      const resolved = resolveIntroProvider(name);
      if ("error" in resolved) {
        providerResults.push({
          provider: name,
          skipped: true,
          reason: resolved.error,
        });
        continue;
      }

      const providerLimit = Math.min(resolved.limit, remainingTotal);
      try {
        const stats = await runIntroGeneration({
          db,
          limit: providerLimit,
          ...resolved.config,
          timeoutMs: Number(
            process.env.INTRO_AI_TIMEOUT_MS ?? resolved.config.timeoutMs,
          ),
          dryRun,
          deadlineAt,
          log: (message) => console.log(message),
        });
        providerResults.push({
          provider: resolved.name,
          model: resolved.config.model,
          ...stats,
        });
        totalPicked += stats.picked;
        totalWritten += stats.written;
        totalRejected += stats.rejected;
        totalFailed += stats.failed;
        writtenSlugs.push(...stats.writtenSlugs);
        if (hasExplicitLimit) {
          remainingTotal -= stats.written;
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error("[Cron] intro provider failed:", {
          provider: resolved.name,
          message,
        });
        providerResults.push({
          provider: resolved.name,
          model: resolved.config.model,
          error: message,
        });
      }
    }

    if (!dryRun && writtenSlugs.length > 0) {
      await revalidateAndNotify(writtenSlugs);
    }

    const durationMs = Date.now() - startedAt;
    console.log("[Cron] intro auto done:", {
      mode: requested,
      picked: totalPicked,
      written: totalWritten,
      rejected: totalRejected,
      failed: totalFailed,
      durationMs,
    });
    return NextResponse.json({
      ok: true,
      mode: requested,
      picked: totalPicked,
      written: totalWritten,
      rejected: totalRejected,
      failed: totalFailed,
      writtenSlugs,
      providers: providerResults,
      durationMs,
      generatedAt: new Date().toISOString(),
    });
  }

  const resolved = resolveIntroProvider(requested);
  if ("error" in resolved) {
    console.warn(`[Cron] ${resolved.error}，跳过本次生成。`);
    return NextResponse.json(
      { ok: false, skipped: true, provider: requested, reason: resolved.error },
      { status: 200 },
    );
  }

  const limit = hasExplicitLimit ? limitParam : resolved.limit;

  try {
    const stats = await runIntroGeneration({
      db,
      limit,
      ...resolved.config,
      timeoutMs: Number(
        process.env.INTRO_AI_TIMEOUT_MS ?? resolved.config.timeoutMs,
      ),
      dryRun,
      deadlineAt: startedAt + SINGLE_PROVIDER_DEADLINE_MS,
      log: (message) => console.log(message),
    });

    if (!dryRun && stats.written > 0) {
      await revalidateAndNotify(stats.writtenSlugs);
    }

    const durationMs = Date.now() - startedAt;
    console.log("[Cron] intro done:", {
      provider: resolved.name,
      model: resolved.config.model,
      ...stats,
      durationMs,
    });
    return NextResponse.json({
      ok: true,
      provider: resolved.name,
      model: resolved.config.model,
      ...stats,
      durationMs,
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("[Cron] intro failed:", { provider: resolved.name, message });
    return NextResponse.json(
      {
        ok: false,
        provider: resolved.name,
        message,
        durationMs: Date.now() - startedAt,
      },
      { status: 502 },
    );
  }
}
