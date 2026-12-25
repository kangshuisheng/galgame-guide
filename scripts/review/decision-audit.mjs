#!/usr/bin/env node
/**
 * 对绅士快车（sskche.com）现有评测集执行 `gemini-decision-2` 5 维质量+SFW+反AI味体检。
 *
 * 用法：
 *   node scripts/review/decision-audit.mjs [--out /path/to/report.json]
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { evaluateReviewWithDecisionGate } from "../../lib/review/decision-gate.mjs";

const outIdx = process.argv.indexOf("--out");
const outPath = outIdx >= 0 ? process.argv[outIdx + 1] : "";

const dataPath = join(process.cwd(), "data", "review-pilot.json");
const data = JSON.parse(readFileSync(dataPath, "utf8"));
const reviews = Array.isArray(data.reviews) ? data.reviews : [];

const startedAt = Date.now();
let totalTokens = 0;

const results = new Array(reviews.length);
let nextIdx = 0;
async function worker() {
  while (true) {
    const idx = nextIdx++;
    if (idx >= reviews.length) return;
    const review = reviews[idx];
    const gate = await evaluateReviewWithDecisionGate(review, { strict: true });
    totalTokens += gate.inputTokens || 0;
    results[idx] = {
      slug: review.slug,
      title: review.title,
      passed: gate.passed,
      verdict: gate.verdict,
      verdictConf: gate.verdictConf,
      sfwSafe: gate.sfwSafe,
      aiSlopRisk: gate.aiSlopRisk,
      grounding: gate.grounding,
      readerValue: gate.readerValue,
      reasons: gate.reasons,
    };
  }
}
await Promise.all(Array.from({ length: Math.min(6, reviews.length) }, () => worker()));

const summary = {
  generatedAt: new Date().toISOString(),
  model: "gemini-decision-2",
  totalReviews: reviews.length,
  passed: results.filter((r) => r.passed).length,
  rejected: results.filter((r) => !r.passed).length,
  elapsedSec: Number(((Date.now() - startedAt) / 1000).toFixed(1)),
  totalInputTokens: totalTokens,
  estimatedUsd: Number(((totalTokens / 1_000_000) * 0.1).toFixed(4)),
  items: results,
};

if (outPath) {
  const abs = resolve(outPath);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, JSON.stringify(summary, null, 2), "utf8");
}

console.log(JSON.stringify(summary, null, 2));
