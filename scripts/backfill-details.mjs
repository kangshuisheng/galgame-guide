#!/usr/bin/env node
/**
 * 作品详情回填：把主站单篇正文 + 结构化元数据补进既有 games 行。
 *
 * 背景：2026-12-21 之前 latest 列表接口不返回 content，旧同步链路把标题当
 * summary 写库，导致作品页是无正文的空壳。本脚本按 source_id 逐条调用
 * /api/posts/:id 补拉真实正文，写入 games.detail / games.metadata。
 *
 * 用法：
 *   pnpm detail:backfill --limit=200        # 只补 200 条（试跑）
 *   pnpm detail:backfill                    # 全量（默认每批 20 并发）
 *   pnpm detail:backfill --dry-run          # 只统计，不写库
 *
 * 设计：
 *   - 只处理 detail 为空的行；已有真实正文的跳过，天然可重入。
 *   - 并发上限 20，失败单条跳过并记录，绝不整批中断。
 *   - 主站单篇接口失败（404/超时）不留脏数据，下次可重试。
 */

import nextEnv from "@next/env";
import { createClient } from "@libsql/client";

import { fetchPostDetail } from "../lib/sync/engine.mjs";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const limitArg = args.find((a) => a.startsWith("--limit="));
const limit = limitArg ? Number(limitArg.split("=")[1]) : Infinity;

const dbUrl = process.env.TURSO_DATABASE_URL;
const dbToken = process.env.TURSO_AUTH_TOKEN;
if (!dbUrl) {
  console.error("[Backfill] TURSO_DATABASE_URL is not set. Aborted.");
  process.exit(1);
}

const sourceApiUrl =
  process.env.CONTENT_SOURCE_API_URL ??
  "https://service.krzacg.com/api/posts/latest";

const db = createClient({ url: dbUrl, authToken: dbToken });

const CONCURRENCY = 20;

async function main() {
  const rows = await db.execute(
    `SELECT id, source_id, title, slug FROM games
     WHERE detail IS NULL OR detail = ''
     ORDER BY created_at DESC`
  );
  const targets = rows.rows.slice(0, limit);
  console.log(
    `[Backfill] mode=${dryRun ? "dry-run" : "write"} candidates=${rows.rows.length} targets=${targets.length}`
  );

  let ok = 0;
  let failed = 0;
  let cursor = 0;

  async function worker() {
    while (cursor < targets.length) {
      const row = targets[cursor++];
      const sourceId = String(row.source_id ?? "");
      if (!sourceId) continue;

      const detail = await fetchPostDetail(sourceApiUrl, sourceId, () => {});
      if (!detail || !detail.content) {
        failed += 1;
        continue;
      }
      if (dryRun) {
        ok += 1;
        continue;
      }
      try {
        await db.execute({
          sql: "UPDATE games SET detail = ?, metadata = ? WHERE source_id = ?",
          args: [
            detail.content,
            detail.metadata ? JSON.stringify(detail.metadata) : null,
            sourceId,
          ],
        });
        ok += 1;
      } catch (err) {
        failed += 1;
        console.error(`[Backfill] ${sourceId} write failed: ${err?.message ?? err}`);
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, targets.length) }, () => worker())
  );

  console.log(`[Backfill] done ok=${ok} failed=${failed}`);
}

main().catch((err) => {
  console.error("[Backfill] fatal:", err);
  process.exit(1);
});
