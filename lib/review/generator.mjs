import {
  callChatCompletion,
  REVIEW_PROVIDER_ORDER,
  resolveEndpointAndKey,
  resolveIntroProvider,
} from "../intro/providers.mjs";
import {
  BLOCKED_REVIEW_PATTERN,
  SCORE_KEYS,
  validateReviewEntry,
} from "./validate-core.mjs";
import { evaluateReviewWithDecisionGate } from "./decision-gate.mjs";
import {
  isDirtyArchiveSlug,
  isHardNsfwSlug,
  isHardNsfwTitle,
} from "../sfw-guard.mjs";
import { ackGrowthDispatch, fetchGrowthDispatch } from "../growth/client.mjs";

const VNDB_ENDPOINT = "https://api.vndb.org/kana/vn";

const PLATFORM_TAG_MAP = new Map([
  ["pc", "PC"],
  ["windows", "PC"],
  ["pc游戏", "PC"],
  ["android", "Android"],
  ["安卓", "Android"],
  ["switch", "Switch"],
  ["mac", "Mac"],
  ["macos", "Mac"],
  ["ios", "iOS"],
]);

const SYSTEM_PROMPT = `你是「绅士快车」的 Galgame 与视觉小说编辑。根据给定作品资料，撰写一篇客观、中立、100% 全年龄向（SFW）的深度短评。

硬性规则（违反任一即不合格）：
1. 全篇严格遵守全年龄安全规范，绝对禁止任何成人向、擦边、性描写、低俗或敏感词汇。
2. 只能基于提供的资料与公开常识撰写，不要编造未提供的发售日期、销量数字或具体剧本细节；若未知开发商，写"未公开"。
3. 核心正文总字数（verdict + highlights + issues + audience + body 的全部汉字/标点长度之和）必须严格控制在 530 到 740 字之间！
4. 禁止"攻略"写法，只写体验结论、优势、局限与适合人群。
5. 只输出一个合法 JSON 对象，不要 Markdown 代码块或任何多余说明，结构如下：
{
  "reviewTitle": "15-26字精炼评测副标题",
  "verdict": "55-90字一句话总评",
  "overall": 8.2,
  "scores": { "story": 8.0, "characters": 8.5, "music": 8.0, "art": 8.5, "system": 7.8 },
  "highlights": ["亮点1(12-26字)", "亮点2(12-26字)", "亮点3(12-26字)"],
  "issues": ["不足1(12-26字)", "不足2(12-26字)"],
  "audience": "35-65字适合与不适合的人群说明",
  "similar": [{ "title": "相似作品名1" }, { "title": "相似作品名2" }, { "title": "相似作品名3" }],
  "faq": [
    { "question": "常见问题1", "answer": "简明回答1" },
    { "question": "常见问题2", "answer": "简明回答2" },
    { "question": "常见问题3", "answer": "简明回答3" }
  ],
  "body": [
    "第1段正评(90-120字)",
    "第2段正评(90-120字)",
    "第3段正评(90-120字)",
    "第4段正评(70-110字)"
  ]
}`;

function parseTags(raw) {
  try {
    const parsed = JSON.parse(String(raw ?? "[]"));
    return Array.isArray(parsed) ? parsed.map((t) => String(t).trim()).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function cleanDisplayTitle(raw) {
  return String(raw ?? "")
    .replace(/【.*?】/g, " ")
    .replace(/\[.*?\]/g, " ")
    .replace(/\s*[|｜]?\s*攻略解析.*$/u, "")
    .replace(new RegExp(BLOCKED_REVIEW_PATTERN.source, "giu"), " ")
    .replace(/\s+/g, " ")
    .trim() || "未命名作品";
}

function sanitizeCleanText(text) {
  return String(text ?? "")
    .replace(new RegExp(BLOCKED_REVIEW_PATTERN.source, "giu"), "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractSearchQueries(title) {
  const cleaned = cleanDisplayTitle(title);
  const queries = [];
  const firstToken = cleaned.split(/[\s/／|｜]/)[0]?.trim();
  if (firstToken && firstToken.length >= 2) queries.push(firstToken);
  const latinMatch = cleaned.match(/[A-Za-z0-9][A-Za-z0-9\s:'\-!?.]{3,}/);
  if (latinMatch) queries.push(latinMatch[0].trim());
  if (!queries.includes(cleaned) && cleaned.length >= 2) queries.push(cleaned);
  return [...new Set(queries)].slice(0, 2);
}

function normalizeMatch(str) {
  return String(str ?? "")
    .toLowerCase()
    .replace(/[\s\-_:：;；,.!?'"`~～・/／|｜【】[\]()（）]/g, "");
}

function isVndbCandidateMatch(gameTitle, candidate) {
  const normGame = normalizeMatch(gameTitle);
  if (normGame.length < 2) return false;
  const targets = [candidate?.title, candidate?.alttitle]
    .map(normalizeMatch)
    .filter((s) => s.length >= 2);
  for (const t of targets) {
    if (normGame === t) return true;
    // Allow containment only when the shorter title covers >= 70% of the longer one
    const shorter = Math.min(normGame.length, t.length);
    const longer = Math.max(normGame.length, t.length);
    if (shorter >= 5 && shorter / longer >= 0.7 && (normGame.includes(t) || t.includes(normGame))) {
      return true;
    }
  }
  return false;
}

async function fetchVndbFacts(gameTitle, log) {
  const queries = extractSearchQueries(gameTitle);
  for (const query of queries) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(VNDB_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "sskche-review-generator/1.0 (+https://sskche.com)",
        },
        body: JSON.stringify({
          filters: ["search", "=", query],
          fields: "id,title,alttitle,released,developers.name,platforms,tags.name,rating,votecount,description",
          sort: "searchrank",
          results: 3,
        }),
        signal: controller.signal,
      });
      if (!res.ok) continue;
      const json = await res.json();
      const candidates = Array.isArray(json?.results) ? json.results : [];
      const matched = candidates.find((c) => isVndbCandidateMatch(gameTitle, c));
      if (matched) {
        return {
          vndbId: matched.id || null,
          title: matched.title || null,
          alttitle: matched.alttitle || null,
          developer:
            (matched.developers ?? []).map((d) => d?.name).filter(Boolean).join(" / ") ||
            "未公开",
          releaseDate: matched.released || null,
          platforms: Array.isArray(matched.platforms)
            ? matched.platforms.map((p) => String(p).toUpperCase()).slice(0, 6)
            : [],
          vndbRating: typeof matched.rating === "number" ? matched.rating : null,
          vndbVotes: typeof matched.votecount === "number" ? matched.votecount : null,
          description: sanitizeCleanText(String(matched.description ?? "").replace(/\[[^\]]+\]/g, "")).slice(0, 600),
        };
      }
    } catch (error) {
      log(`[review-gen] VNDB lookup skipped (${query}): ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

function parseJsonObject(text) {
  const raw = String(text ?? "").trim();
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}

function clampScore(value, fallback = 7.8) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.min(9.8, Math.max(4.0, n)) * 10) / 10;
}

function normalizeReviewCandidate(parsed, game, vndbFacts, cleanGenres, cleanPlatforms, cleanSummary) {
  const scores = {};
  for (const key of SCORE_KEYS) {
    scores[key] = clampScore(parsed?.scores?.[key], 7.8);
  }
  const avgScore =
    Math.round(
      ((scores.story + scores.characters + scores.music + scores.art + scores.system) / 5) * 10,
    ) / 10;
  const overall = clampScore(parsed?.overall, avgScore);

  const similar = Array.isArray(parsed?.similar)
    ? parsed.similar
        .map((item) => ({
          title: sanitizeCleanText(typeof item === "string" ? item : item?.title ?? ""),
        }))
        .filter((item) => item.title.length > 0)
        .slice(0, 4)
    : [];

  const faq = Array.isArray(parsed?.faq)
    ? parsed.faq
        .map((item) => ({
          question: sanitizeCleanText(item?.question ?? ""),
          answer: sanitizeCleanText(item?.answer ?? ""),
        }))
        .filter((item) => item.question.length > 2 && item.answer.length > 4)
        .slice(0, 4)
    : [];

  const highlights = Array.isArray(parsed?.highlights)
    ? parsed.highlights.map((s) => sanitizeCleanText(s)).filter(Boolean).slice(0, 5)
    : [];
  const issues = Array.isArray(parsed?.issues)
    ? parsed.issues.map((s) => sanitizeCleanText(s)).filter(Boolean).slice(0, 4)
    : [];
  const body = Array.isArray(parsed?.body)
    ? parsed.body.map((s) => sanitizeCleanText(s)).filter(Boolean).slice(0, 6)
    : [];

  const reviewSlug = vndbFacts?.vndbId
    ? `rev-${vndbFacts.vndbId}-${String(game.slug).slice(-6)}`
    : `rev-${String(game.slug)}`;

  return {
    slug: reviewSlug,
    title: cleanDisplayTitle(game.title),
    originalTitle: vndbFacts?.alttitle || vndbFacts?.title || null,
    developer: vndbFacts?.developer || "未公开",
    releaseDate: vndbFacts?.releaseDate || null,
    platforms:
      vndbFacts?.platforms?.length > 0
        ? vndbFacts.platforms
        : cleanPlatforms.length > 0
          ? cleanPlatforms
          : ["PC"],
    genres: cleanGenres.length > 0 ? cleanGenres : ["视觉小说", "ADV"],
    summary: cleanSummary.slice(0, 260),
    guideSlug: game.slug,
    vndbId: vndbFacts?.vndbId || null,
    vndbRating: vndbFacts?.vndbRating ?? null,
    vndbVotes: vndbFacts?.vndbVotes ?? null,
    reviewTitle: sanitizeCleanText(parsed?.reviewTitle ?? ""),
    verdict: sanitizeCleanText(parsed?.verdict ?? ""),
    overall,
    scores,
    highlights,
    issues,
    audience: sanitizeCleanText(parsed?.audience ?? ""),
    similar,
    faq,
    body,
    author: "绅士快车编辑部",
  };
}

function buildReviewUserPrompt({ title, genres, summary, vndbFacts }) {
  return [
    `作品标题：${title}`,
    `类型标签：${genres.join("、") || "视觉小说"}`,
    `资料简介：${summary}`,
    vndbFacts
      ? `VNDB 公开参考：原名=${vndbFacts.alttitle || vndbFacts.title || "未知"}，开发商=${vndbFacts.developer}，发行日=${vndbFacts.releaseDate || "未知"}，评分=${vndbFacts.vndbRating ?? "未知"}(${vndbFacts.vndbVotes ?? 0}票)${vndbFacts.description ? `，简介=${vndbFacts.description}` : ""}`
      : "VNDB 公开参考：暂无精确匹配，developer 请填「未公开」。",
  ].join("\n");
}

async function generateWithProviderChain(promptData, game, vndbFacts, cleanGenres, cleanPlatforms, cleanSummary, log) {
  for (const providerName of REVIEW_PROVIDER_ORDER) {
    const resolved = resolveIntroProvider(providerName);
    if ("error" in resolved) continue;

    const { endpoint, token } = resolveEndpointAndKey(resolved.config);
    if (!endpoint || !token) continue;

    const baseMessages = [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: buildReviewUserPrompt(promptData) },
    ];

    try {
      const text = await callChatCompletion(
        {
          endpoint,
          apiKey: token,
          model: resolved.config.model,
          extraBody: resolved.config.extraBody,
          maxRetries: 1,
          retryDelayMs: 5000,
          temperature: 0.4,
          maxTokens: 2200,
        },
        baseMessages,
        Math.max(resolved.config.timeoutMs ?? 25000, 35000),
      );
      const parsed = parseJsonObject(text);
      if (!parsed) {
        log(`[review-gen] ${resolved.name} 返回非 JSON，切换下一供应商`);
        continue;
      }

      let candidate = normalizeReviewCandidate(
        parsed,
        game,
        vndbFacts,
        cleanGenres,
        cleanPlatforms,
        cleanSummary,
      );
      let errors = validateReviewEntry(candidate);

      if (errors.length > 0) {
        const retryMessages = [
          ...baseMessages,
          { role: "assistant", content: text.slice(0, 1200) || "{}" },
          {
            role: "user",
            content: `上一次输出未通过校验：${errors.join("; ")}。请立即修正并只输出合法 JSON：确保核心正文总字数在 550-730 字之间，不包含任何成人/敏感词，highlights 至少 3 条，issues 至少 2 条，similar 至少 3 条，faq 至少 3 条，body 至少 3 段。`,
          },
        ];
        const retryText = await callChatCompletion(
          {
            endpoint,
            apiKey: token,
            model: resolved.config.model,
            extraBody: resolved.config.extraBody,
            maxRetries: 0,
            temperature: 0.3,
            maxTokens: 2200,
          },
          retryMessages,
          Math.max(resolved.config.timeoutMs ?? 25000, 35000),
        );
        const retryParsed = parseJsonObject(retryText);
        if (retryParsed) {
          candidate = normalizeReviewCandidate(
            retryParsed,
            game,
            vndbFacts,
            cleanGenres,
            cleanPlatforms,
            cleanSummary,
          );
          errors = validateReviewEntry(candidate);
        }
      }

      if (errors.length === 0) {
        const gate = await evaluateReviewWithDecisionGate(candidate);
        if (gate.passed) {
          if (!gate.skipped) {
            log(
              `[review-gen] gemini-decision-2 通过 (${candidate.slug}): verdict=${gate.verdict}, sfw=${gate.sfwSafe}, aiSlop=${gate.aiSlopRisk}, value=${gate.readerValue}`,
            );
          }
          return { provider: resolved.name, model: resolved.config.model, review: candidate, decisionGate: gate };
        }
        log(
          `[review-gen] ${resolved.name} 未通过 gemini-decision-2 质检 (${gate.reasons.join(", ")})，尝试下一供应商`,
        );
        continue;
      }
      log(`[review-gen] ${resolved.name} 校验仍未通过 (${errors.join("; ")})，尝试下一供应商`);
    } catch (error) {
      log(
        `[review-gen] ${resolved.name} 调用失败：${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  return null;
}

/**
 * 为尚未撰写评测的高热度作品自动生成 100% SFW 五维短评。
 * @param {object} options
 * @param {import("@libsql/client").Client} options.db
 * @param {number} [options.limit]
 * @param {boolean} [options.dryRun]
 * @param {(message: string) => void} [options.log]
 * @returns {Promise<{picked: number, written: number, skipped: number, failed: number, dryRun: boolean, writtenReviews: Array<{slug: string, guideSlug: string, title: string, overall: number, provider: string, model: string}>}>}
 */
export async function runReviewGeneration({
  db,
  limit = 2,
  dryRun = false,
  log = () => {},
}) {
  const safeLimit = Math.min(Math.max(1, Number(limit) || 2), 5);
  const poolLimit = Math.max(safeLimit * 8, 25);

  // 优先消费主站增长大脑分派的高曝光评测需求词，再回退到默认热度排序
  const demandMatchedRows = [];
  const demandKeywordBySlug = new Map();
  const dispatchedReviews = await fetchGrowthDispatch({
    action: "review",
    limit: 10,
    log,
  });
  for (const item of dispatchedReviews) {
    const kw = String(item?.core_topic || item?.keyword || "").trim();
    if (!kw || kw.length < 2 || isHardNsfwTitle(kw)) continue;
    const hit = await db.execute({
      sql: `SELECT slug, title, tags, summary, ai_intro, views
            FROM games
            WHERE title LIKE ?
              AND length(COALESCE(ai_intro, summary, '')) >= 60
              AND slug NOT IN (SELECT COALESCE(guide_slug, '') FROM review_games WHERE guide_slug IS NOT NULL)
              AND title NOT IN (SELECT title FROM review_games)
            ORDER BY views DESC
            LIMIT 2`,
      args: [`%${kw}%`],
    });
    for (const row of hit.rows) {
      const s = String(row.slug ?? "");
      if (s && !demandKeywordBySlug.has(s)) {
        demandKeywordBySlug.set(s, String(item.keyword || kw));
        demandMatchedRows.push(row);
      }
    }
  }

  const candidates = await db.execute({
    sql: `SELECT slug, title, tags, summary, ai_intro, views
          FROM games
          WHERE length(COALESCE(ai_intro, summary, '')) >= 60
            AND slug NOT IN (SELECT COALESCE(guide_slug, '') FROM review_games WHERE guide_slug IS NOT NULL)
            AND title NOT IN (SELECT title FROM review_games)
          ORDER BY (CASE WHEN ai_intro IS NOT NULL AND length(ai_intro) >= 60 THEN 1 ELSE 0 END) DESC, views DESC
          LIMIT ?`,
    args: [poolLimit],
  });

  const mergedRows = [...demandMatchedRows];
  const seenCandidateSlugs = new Set(mergedRows.map((r) => String(r.slug ?? "")));
  for (const row of candidates.rows) {
    const s = String(row.slug ?? "");
    if (!seenCandidateSlugs.has(s)) {
      seenCandidateSlugs.add(s);
      mergedRows.push(row);
    }
  }

  const stats = {
    picked: 0,
    written: 0,
    skipped: 0,
    failed: 0,
    demandMatched: demandMatchedRows.length,
    dryRun,
    /** @type {Array<{slug: string, guideSlug: string, title: string, overall: number, provider: string, model: string}>} */
    writtenReviews: [],
  };

  for (const row of mergedRows) {
    if (stats.written >= safeLimit) break;
    if (
      isHardNsfwSlug(row.slug) ||
      isDirtyArchiveSlug(row.slug) ||
      isHardNsfwTitle(row.title)
    ) {
      continue;
    }
    stats.picked += 1;

    const title = cleanDisplayTitle(row.title);
    const rawTags = parseTags(row.tags);
    const platforms = [];
    const genres = [];
    for (const tag of rawTags) {
      if (BLOCKED_REVIEW_PATTERN.test(tag)) continue;
      const mappedPlatform = PLATFORM_TAG_MAP.get(tag.toLowerCase());
      if (mappedPlatform) {
        if (!platforms.includes(mappedPlatform)) platforms.push(mappedPlatform);
      } else if (tag.length <= 16 && genres.length < 5 && !genres.includes(tag)) {
        genres.push(tag);
      }
    }

    const cleanSummary = sanitizeCleanText(
      String(row.ai_intro || "").trim().length >= 40 ? row.ai_intro : row.summary,
    );
    if (cleanSummary.length < 40) {
      stats.skipped += 1;
      continue;
    }

    const vndbFacts = await fetchVndbFacts(title, log);
    // 精品策略：没有精确匹配 VNDB 档案的作品一律跳过，禁止凭空编造评测与开发商
    if (!vndbFacts?.vndbId) {
      stats.skipped += 1;
      log(`[review-gen] 跳过 ${row.slug}：未精确匹配 VNDB 条目`);
      continue;
    }
    const existingVndb = await db.execute({
      sql: "SELECT slug FROM review_games WHERE vndb_id = ? LIMIT 1",
      args: [vndbFacts.vndbId],
    });
    if (existingVndb.rows.length > 0) {
      stats.skipped += 1;
      log(`[review-gen] 跳过 ${row.slug}：VNDB ${vndbFacts.vndbId} 已存在评测`);
      continue;
    }
    const generated = await generateWithProviderChain(
      { title, genres, summary: cleanSummary, vndbFacts },
      row,
      vndbFacts,
      genres,
      platforms,
      cleanSummary,
      log,
    );

    if (!generated) {
      stats.failed += 1;
      log(`[review-gen] 放弃 ${row.slug}：所有已配置供应商均未产出合格评测`);
      continue;
    }

    const { review, provider, model } = generated;
    const now = new Date().toISOString();

    if (!dryRun) {
      await db.execute({
        sql: `INSERT INTO review_games (
                slug, title, original_title, developer, release_date, platforms, genres,
                summary, guide_slug, vndb_id, vndb_rating, vndb_votes, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(slug) DO UPDATE SET
                title = excluded.title,
                original_title = excluded.original_title,
                developer = excluded.developer,
                release_date = excluded.release_date,
                platforms = excluded.platforms,
                genres = excluded.genres,
                summary = excluded.summary,
                guide_slug = excluded.guide_slug,
                vndb_id = excluded.vndb_id,
                vndb_rating = excluded.vndb_rating,
                vndb_votes = excluded.vndb_votes,
                updated_at = excluded.updated_at`,
        args: [
          review.slug,
          review.title,
          review.originalTitle ?? null,
          review.developer,
          review.releaseDate ?? null,
          JSON.stringify(review.platforms),
          JSON.stringify(review.genres),
          review.summary,
          review.guideSlug,
          review.vndbId ?? null,
          review.vndbRating ?? null,
          review.vndbVotes ?? null,
          now,
        ],
      });

      await db.execute({
        sql: `INSERT INTO reviews (
                game_slug, review_title, verdict, overall, scores, highlights, issues,
                audience, similar, faq, body, author, status, published_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)
              ON CONFLICT(game_slug) DO UPDATE SET
                review_title = excluded.review_title,
                verdict = excluded.verdict,
                overall = excluded.overall,
                scores = excluded.scores,
                highlights = excluded.highlights,
                issues = excluded.issues,
                audience = excluded.audience,
                similar = excluded.similar,
                faq = excluded.faq,
                body = excluded.body,
                author = excluded.author,
                status = excluded.status,
                published_at = excluded.published_at,
                updated_at = excluded.updated_at`,
        args: [
          review.slug,
          review.reviewTitle,
          review.verdict,
          review.overall,
          JSON.stringify(review.scores),
          JSON.stringify(review.highlights),
          JSON.stringify(review.issues),
          review.audience,
          JSON.stringify(review.similar),
          JSON.stringify(review.faq),
          JSON.stringify(review.body),
          review.author,
          now,
          now,
        ],
      });

      await db.execute({
        sql: "DELETE FROM review_sources WHERE game_slug = ?",
        args: [review.slug],
      });
      if (review.vndbId) {
        await db.execute({
          sql: `INSERT INTO review_sources (game_slug, source_type, url, title, note, fetched_at)
                VALUES (?, 'vndb', ?, 'VNDB 作品页', '自动生成核对参考', ?)`,
          args: [review.slug, `https://vndb.org/${review.vndbId}`, now],
        });
      }
      const matchedDemandKw = demandKeywordBySlug.get(String(row.slug ?? ""));
      if (matchedDemandKw) {
        await ackGrowthDispatch({
          keyword: matchedDemandKw,
          dispatchedRef: `/review/${review.slug}`,
          status: "completed",
          log,
        });
      }
    }

    stats.written += 1;
    stats.writtenReviews.push({
      slug: review.slug,
      guideSlug: review.guideSlug,
      title: review.title,
      overall: review.overall,
      provider,
      model,
    });
    log(`[review-gen] 完成 ${review.slug} (${review.title}) via ${provider}`);
  }

  return stats;
}
