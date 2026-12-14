import {
  callChatCompletion,
  REVIEW_PROVIDER_ORDER,
  resolveEndpointAndKey,
  resolveIntroProvider,
} from "../intro/providers.mjs";
import { isBlockedSfwText, isHardNsfwSlug } from "../sfw-guard.mjs";
import { ackGrowthDispatch, fetchGrowthDispatch } from "../growth/client.mjs";

const SYSTEM_PROMPT = `你是「绅士快车」的视觉小说与 Galgame 资料编辑。请围绕给定主题词，撰写一篇 100% 全年龄向（SFW）、实用清晰的入门指南或排障教程。

硬性规则（违反任一即不合格）：
1. 绝对禁止任何成人向、擦边、低俗、违法或敏感词汇，也禁止提及具体第三方资源站域名或虚构下载链接。
2. 内容必须客观实用，聚焦于平台适配、引擎识别、模拟器操作、解压排障、选作方法等通用知识，不编造不存在的软件版本号。
3. 只输出一个合法 JSON 对象，不要 Markdown 代码块，结构如下：
{
  "slug": "简短小写英文连字符slug（如 krkr2-font-fix，3-48字符，仅限 a-z0-9-）",
  "title": "16-34字清晰中文标题",
  "summary": "65-130字一句话摘要",
  "category": "emulator | download | troubleshoot | sites | roundup",
  "sections": [
    { "heading": "小节标题1", "paragraphs": ["正文段1(80-150字)", "正文段2(80-150字)"] },
    { "heading": "小节标题2", "paragraphs": ["正文段1(80-150字)", "正文段2(80-150字)"] },
    { "heading": "小节标题3", "paragraphs": ["正文段1(80-150字)"] }
  ],
  "faq": [
    { "question": "常见问题1", "answer": "简明回答1(30-80字)" },
    { "question": "常见问题2", "answer": "简明回答2(30-80字)" },
    { "question": "常见问题3", "answer": "简明回答3(30-80字)" }
  ]
}`;

const VALID_CATEGORIES = new Set([
  "emulator",
  "download",
  "troubleshoot",
  "sites",
  "roundup",
]);

function normalizeSlug(raw) {
  return String(raw ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}

function parseJsonObject(raw) {
  const text = String(raw ?? "").trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}

export function validateGuidePayload(payload) {
  const errors = [];
  if (!payload || typeof payload !== "object") {
    return { errors: ["返回非 JSON 对象"], normalized: null };
  }

  const slug = normalizeSlug(payload.slug);
  const title = String(payload.title ?? "").trim();
  const summary = String(payload.summary ?? "").trim();
  const category = VALID_CATEGORIES.has(payload.category)
    ? payload.category
    : "troubleshoot";
  const sections = Array.isArray(payload.sections)
    ? payload.sections
        .map((s) => ({
          heading: String(s?.heading ?? "").trim(),
          paragraphs: Array.isArray(s?.paragraphs)
            ? s.paragraphs.map((p) => String(p ?? "").trim()).filter(Boolean)
            : [],
        }))
        .filter((s) => s.heading.length >= 2 && s.paragraphs.length > 0)
    : [];
  const faq = Array.isArray(payload.faq)
    ? payload.faq
        .map((f) => ({
          question: String(f?.question ?? "").trim(),
          answer: String(f?.answer ?? "").trim(),
        }))
        .filter((f) => f.question.length >= 4 && f.answer.length >= 10)
    : [];

  if (slug.length < 4 || isHardNsfwSlug(slug)) errors.push("slug 不合法或命中敏感词");
  if (title.length < 10 || title.length > 50) errors.push("标题长度越界");
  if (summary.length < 40 || summary.length > 200) errors.push("摘要长度越界");
  if (sections.length < 2) errors.push("正文小节少于 2 节");
  if (faq.length < 2) errors.push("FAQ 少于 2 条");

  const allText = [
    title,
    summary,
    ...sections.flatMap((s) => [s.heading, ...s.paragraphs]),
    ...faq.flatMap((f) => [f.question, f.answer]),
  ].join("\n");

  if (isBlockedSfwText(allText)) errors.push("正文命中 100% SFW 黑名单");
  if (/https?:\/\//i.test(allText)) errors.push("禁止虚构或硬编码外部 URL");

  return {
    errors,
    normalized: { slug, title, summary, category, sections, faq },
  };
}

export async function generateGuideWithChain(
  keyword,
  suggestedTitle,
  log = () => {},
  options = {},
) {
  const providerOrder = Array.isArray(options.providerOrder)
    ? options.providerOrder
    : REVIEW_PROVIDER_ORDER;
  const retryDelayMs =
    typeof options.retryDelayMs === "number" ? options.retryDelayMs : 5000;
  const maxRetries =
    typeof options.maxRetries === "number" ? options.maxRetries : 1;

  const userPrompt = [
    `目标搜索主题词：${keyword}`,
    suggestedTitle ? `参考方向：${suggestedTitle}` : "",
    "请围绕这个主题撰写面向新手的 100% 全年龄实用指南。",
  ]
    .filter(Boolean)
    .join("\n");

  const baseMessages = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: userPrompt },
  ];

  let attempted = 0;

  for (const providerName of providerOrder) {
    const resolved = resolveIntroProvider(providerName);
    if ("error" in resolved) continue;

    const { endpoint, token } = resolveEndpointAndKey(resolved.config);
    if (!endpoint || !token) continue;

    attempted += 1;
    const timeoutMs = Math.max(resolved.config.timeoutMs ?? 25000, 35000);

    try {
      const raw = await callChatCompletion(
        {
          endpoint,
          apiKey: token,
          model: resolved.config.model,
          extraBody: resolved.config.extraBody,
          maxRetries,
          retryDelayMs,
          temperature: 0.4,
          maxTokens: 2000,
        },
        baseMessages,
        timeoutMs,
      );
      const parsed = parseJsonObject(raw);
      if (!parsed) {
        log(`[guide-gen] ${resolved.name} 返回非 JSON，切换下一供应商`);
        continue;
      }

      let { errors, normalized } = validateGuidePayload(parsed);

      if (errors.length > 0) {
        const retryMessages = [
          ...baseMessages,
          { role: "assistant", content: raw.slice(0, 1200) || "{}" },
          {
            role: "user",
            content: `上一次输出未通过校验：${errors.join("; ")}。请立即修正并只输出合法 JSON 对象：slug 仅限小写字母/数字/连字符（4-48字符），title 16-34 字，summary 65-130 字，sections 至少 2 节，faq 至少 2 条，禁止任何成人/敏感词，且禁止出现任何 http(s):// 外部链接。`,
          },
        ];
        const retryRaw = await callChatCompletion(
          {
            endpoint,
            apiKey: token,
            model: resolved.config.model,
            extraBody: resolved.config.extraBody,
            maxRetries: 0,
            retryDelayMs: 0,
            temperature: 0.3,
            maxTokens: 2000,
          },
          retryMessages,
          timeoutMs,
        );
        const retryParsed = parseJsonObject(retryRaw);
        if (retryParsed) {
          ({ errors, normalized } = validateGuidePayload(retryParsed));
        }
      }

      if (errors.length === 0 && normalized) {
        return {
          provider: resolved.name,
          model: resolved.config.model,
          guide: normalized,
        };
      }
      log(
        `[guide-gen] ${resolved.name} 校验未通过 (${errors.join("; ")})，切换下一供应商`,
      );
    } catch (err) {
      log(
        `[guide-gen] ${resolved.name} 调用失败：${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  if (attempted === 0) {
    log("[guide-gen] 无可用 AI 供应商（请至少配置 GEMINI_API_KEY / DEEPSEEK_API_KEY 之一）");
  }
  return null;
}

/**
 * 从主站增长大脑拉取教程类高需求词，自动生成 100% SFW 专题教程并入库 Turso。
 * @param {object} options
 * @param {import("@libsql/client").Client} options.db
 * @param {number} [options.limit]
 * @param {boolean} [options.dryRun]
 * @param {(message: string) => void} [options.log]
 */
export async function runGuideGeneration({
  db,
  limit = 1,
  dryRun = false,
  log = () => {},
}) {
  const safeLimit = Math.min(Math.max(1, Number(limit) || 1), 2);
  await db.execute(`
    CREATE TABLE IF NOT EXISTS guide_articles (
      slug TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'troubleshoot',
      source_keyword TEXT,
      sections_json TEXT NOT NULL,
      faq_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'published',
      published_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  const dispatched = await fetchGrowthDispatch({
    action: "guide",
    limit: safeLimit * 4,
    log,
  });

  const existingRes = await db.execute(
    `SELECT slug, source_keyword FROM guide_articles`,
  );
  const existingSlugs = new Set(
    existingRes.rows.map((r) => String(r.slug ?? "").toLowerCase()),
  );
  const existingKeywords = new Set(
    existingRes.rows
      .map((r) => String(r.source_keyword ?? "").trim().toLowerCase())
      .filter(Boolean),
  );

  const stats = {
    dispatchedCount: dispatched.length,
    picked: 0,
    written: 0,
    skipped: 0,
    failed: 0,
    dryRun,
    /** @type {Array<{slug: string, title: string, keyword: string, provider: string, model: string}>} */
    writtenGuides: [],
  };

  for (const item of dispatched) {
    if (stats.written >= safeLimit) break;
    const keyword = String(item?.keyword ?? "").trim();
    if (!keyword || existingKeywords.has(keyword.toLowerCase())) {
      stats.skipped += 1;
      continue;
    }
    if (isBlockedSfwText(keyword)) {
      stats.skipped += 1;
      if (!dryRun) {
        await ackGrowthDispatch({
          keyword,
          dispatchedRef: "sfw-skipped",
          status: "dismissed",
          log,
        });
      }
      continue;
    }

    stats.picked += 1;
    const generated = await generateGuideWithChain(
      keyword,
      item?.suggested_title ?? "",
      log,
    );
    if (!generated) {
      stats.failed += 1;
      continue;
    }

    const { guide, provider, model } = generated;
    if (existingSlugs.has(guide.slug.toLowerCase())) {
      stats.skipped += 1;
      continue;
    }

    const now = new Date().toISOString();
    if (!dryRun) {
      await db.execute({
        sql: `INSERT INTO guide_articles (
                slug, title, summary, category, source_keyword,
                sections_json, faq_json, status, published_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, 'published', ?, ?)
              ON CONFLICT(slug) DO UPDATE SET
                title = excluded.title,
                summary = excluded.summary,
                category = excluded.category,
                sections_json = excluded.sections_json,
                faq_json = excluded.faq_json,
                updated_at = excluded.updated_at`,
        args: [
          guide.slug,
          guide.title,
          guide.summary,
          guide.category,
          keyword,
          JSON.stringify(guide.sections),
          JSON.stringify(guide.faq),
          now,
          now,
        ],
      });
      await ackGrowthDispatch({
        keyword,
        dispatchedRef: `/guide/${guide.slug}`,
        status: "completed",
        log,
      });
    }

    existingSlugs.add(guide.slug.toLowerCase());
    existingKeywords.add(keyword.toLowerCase());
    stats.written += 1;
    stats.writtenGuides.push({
      slug: guide.slug,
      title: guide.title,
      keyword,
      provider,
      model,
    });
    log(`[guide-gen] 完成 /guide/${guide.slug} (${guide.title}) via ${provider}`);
  }

  return stats;
}
