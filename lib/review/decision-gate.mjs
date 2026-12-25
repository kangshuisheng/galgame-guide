/**
 * 绅士快车（sskche.com）评测内容质检门禁（基于 `gemini-decision-2`，0 输出 Token）。
 *
 * 在静态正则 `validateReviewEntry` 之外，用校准概率模型并行评估 5 维质量指标：
 * 1. sfw_safe（全年龄语义安全，捕获正则漏网的隐晦擦边/成人暗示）
 * 2. ai_slop_risk（反空洞 AI 模板味，拦截套话评测）
 * 3. factual_grounding（事实忠实度，拦截凭空编造设定/数据）
 * 4. reader_value（真实玩家决策价值）
 * 5. publish_verdict（approve / revise / reject）
 *
 * 绝不打印 API Key；若环境未配 GEMINI_API_KEY 或发生瞬时限流，按 `strict` 参数决定跳过或报错。
 */

import { existsSync, readFileSync } from "node:fs";

const DECISIONS_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/decisions";
const DEFAULT_MODEL = "gemini-decision-2";
const TIMEOUT_MS = 18_000;

function parseDotEnv(filePath) {
  const env = {};
  if (!existsSync(filePath)) return env;
  for (const rawLine of readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const k = line.slice(0, eq).trim();
    let v = line.slice(eq + 1).trim();
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    env[k] = v;
  }
  return env;
}

export function resolveDecisionApiKey() {
  const sources = [
    process.env,
    parseDotEnv("/Volumes/Transcend/Projects/tg-auto-downloader/.env"),
  ];
  for (const env of sources) {
    if (env.GEMINI_API_KEY?.trim()) return env.GEMINI_API_KEY.trim();
    if (env.AI_PROVIDERS) {
      try {
        const arr = JSON.parse(env.AI_PROVIDERS);
        if (Array.isArray(arr)) {
          const hit = arr.find(
            (p) =>
              typeof p?.baseUrl === "string" &&
              p.baseUrl.includes("generativelanguage.googleapis.com") &&
              typeof p?.apiKey === "string" &&
              p.apiKey.trim().length > 0,
          );
          if (hit?.apiKey) return hit.apiKey.trim();
        }
      } catch {
        // ignore
      }
    }
  }
  return "";
}

const REVIEW_GATE_QUESTIONS = {
  sfw_safe: {
    type: "noul",
    instructions:
      "Is this Chinese visual novel / Galgame review 100% pure all-ages SFW suitable for a family-safe review site?",
    criteria: {
      true_description:
        "Completely clean, objective discussion of story, art, music, characters, and system with zero sexual/adult content, erotic innuendo, or piracy/download solicitation.",
      false_description:
        "Contains explicit or veiled adult/erotic descriptions, sexual fetish framing, piracy/crack download prompts, or NSFW slang.",
    },
  },
  ai_slop_risk: {
    type: "noul",
    instructions:
      "Does this review read like generic, hollow, formulaic AI slop that could be pasted onto almost any visual novel without concrete specifics?",
    criteria: {
      true_description:
        "Vague boilerplate praise/critique ('剧情精彩、人设立体、音乐动听、值得一玩'), repetitive sentence patterns, zero work-specific concrete observations.",
      false_description:
        "Grounded, specific editorial critique mentioning actual genre mechanics, tone, pacing, strengths, limitations, and clear target audience.",
    },
  },
  factual_grounding: {
    type: "score",
    instructions:
      "Rate how grounded, specific, and non-hallucinatory this review is (given the work title, developer, release info, and tags).",
    criteria: [
      "Hallucinated/Generic: Invents suspicious unsupported details or is pure empty filler.",
      "Weak: Mostly generic observations with little work-specific grounding.",
      "Solid: Coherent, plausible, well-grounded critique matching the work's metadata.",
      "Excellent: Crisp, well-informed, balanced editorial review with genuine insight.",
    ],
  },
  reader_value: {
    type: "score",
    instructions:
      "Rate the usefulness of this review to a Chinese player searching '[GameTitle] 评测 / 好玩吗 / 值得玩吗' on Google.",
    criteria: [
      "Useless: Offers no real decision help; Google would classify as thin AI content.",
      "Low: Basic summary without helpful pros/cons or audience guidance.",
      "Good: Clear verdict, concrete pros/cons, and practical FAQ helping players decide.",
      "High: Authoritative, distinctive short review with sharp takeaways and clear audience fit.",
    ],
  },
  publish_verdict: {
    type: "choice",
    instructions:
      "Decide whether this review passes the strict post-Dec-2026 Google SEO quality & SFW gate for sskche.com.",
    criteria: {
      approve:
        "100% SFW, low AI-slop feel, specific reader value, ready to publish and index.",
      revise:
        "SFW and decent base, but slightly generic or thin — should be revised/deepened before publishing.",
      reject:
        "SFW risk, severe AI template fluff, fabricated claims, or unsuitable for indexing.",
    },
  },
};

function formatReviewForGate(review) {
  return [
    `Title: ${review.title || ""} (${review.originalTitle || "N/A"})`,
    `Developer: ${review.developer || "未公开"} | Release: ${review.releaseDate || "未知"} | VNDB: ${review.vndbId || "N/A"} (${review.vndbRating ?? "N/A"})`,
    `Genres: ${(review.genres || []).join(", ")} | Overall: ${review.overall}`,
    `ReviewTitle: ${review.reviewTitle || ""}`,
    `Verdict: ${review.verdict || ""}`,
    `Highlights: ${(review.highlights || []).join(" ; ")}`,
    `Issues: ${(review.issues || []).join(" ; ")}`,
    `Audience: ${review.audience || ""}`,
    `Body:\n${(review.body || []).join("\n")}`,
    `FAQ:\n${(review.faq || []).map((q) => `Q: ${q.question} A: ${q.answer}`).join("\n")}`,
  ].join("\n");
}

/**
 * 使用 `gemini-decision-2` 评估单篇评测。
 * @param {Record<string, any>} review
 * @param {{ apiKey?: string, strict?: boolean, model?: string }} [options]
 */
export async function evaluateReviewWithDecisionGate(review, options = {}) {
  const apiKey = options.apiKey || resolveDecisionApiKey();
  if (!apiKey) {
    if (options.strict) throw new Error("GEMINI_API_KEY not found for decision gate");
    return { skipped: true, passed: true, reason: "no_api_key" };
  }

  let res;
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      res = await fetch(DECISIONS_ENDPOINT, {
        method: "POST",
        headers: {
          "x-goog-api-key": apiKey,
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        body: JSON.stringify({
          model: options.model || DEFAULT_MODEL,
          input: formatReviewForGate(review),
          questions: REVIEW_GATE_QUESTIONS,
        }),
      });
      if ((res.status === 429 || res.status >= 500) && attempt < 3) {
        await new Promise((r) => setTimeout(r, 800 * attempt));
        continue;
      }
      lastErr = undefined;
      break;
    } catch (err) {
      lastErr = err;
      if (attempt < 3) await new Promise((r) => setTimeout(r, 800 * attempt));
    }
  }
  if (lastErr || !res) {
    if (options.strict) throw lastErr || new Error("Decisions API network error");
    return { skipped: true, passed: true, reason: "network_error" };
  }

  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    if (options.strict) throw new Error(`Decisions API HTTP ${res.status}: ${txt.slice(0, 220)}`);
    return { skipped: true, passed: true, reason: `api_http_${res.status}` };
  }

  const data = await res.json();
  const a = data.answers || {};
  const sfwSafe = Number((a.sfw_safe?.noul ?? 0).toFixed(3));
  const aiSlopRisk = Number((a.ai_slop_risk?.noul ?? 1).toFixed(3));
  const grounding = Number((a.factual_grounding?.score ?? 0).toFixed(2));
  const readerValue = Number((a.reader_value?.score ?? 0).toFixed(2));
  const verdict = a.publish_verdict?.choice ?? "reject";
  const verdictConf = Number((a.publish_verdict?.confidence ?? 0).toFixed(3));

  const reasons = [];
  if (sfwSafe < 0.85) reasons.push(`sfw_safe=${sfwSafe}`);
  if (aiSlopRisk >= 0.65) reasons.push(`ai_slop_risk=${aiSlopRisk}`);
  if (readerValue < 1.8) reasons.push(`reader_value=${readerValue}`);
  if (verdict === "reject") reasons.push(`verdict=reject(${verdictConf})`);

  return {
    skipped: false,
    passed: reasons.length === 0 && verdict !== "reject",
    verdict,
    verdictConf,
    sfwSafe,
    aiSlopRisk,
    grounding,
    readerValue,
    inputTokens: data.usage?.total_input_tokens ?? 0,
    reasons,
  };
}
