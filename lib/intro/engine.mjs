import { callChatCompletion } from "./providers.mjs";
import {
  HARD_NSFW_PATTERN,
  isDirtyArchiveSlug,
  isHardNsfwSlug,
  isHardNsfwTitle,
} from "../sfw-guard.mjs";

/**
 * 每日增量生成「中性作品介绍」。
 *
 * 为什么要有这个：主站每篇帖子已经有一份结构化正文（游戏介绍 / 剧情 / 特点 /
 * 资源信息），但里面混着成人向表述。卫星站的目标是做成可被搜索引擎正常收录的
 * 作品资料页，所以要把同一份内容改写成中性表述 —— 不是重新创作，是改写。
 *
 * 三条硬约束：
 *   1. 只能使用输入里出现的信息。数字（时长/体积/版本号）必须能在输入里找到出处，
 *      这是最容易露馅的编造点，用脚本卡死。
 *   2. 不得出现成人向词与主观评价。
 *   3. Cloudflare 每天只跑一小批（默认 100 条，约 20% 账号额度），给主站留余量。
 *      ZenMux / Groq 是另一套免费额度，按各自限流在 300s 函数里尽量跑满。
 */

/** 成人向词、主观评价与失真全年龄宣称，命中即判不合格。与 lib/sfw-guard.mjs 保持同源语义。 */
export const REJECT_PATTERN = new RegExp(
  `${HARD_NSFW_PATTERN.source}|神作|必玩|强烈推荐|值得一玩|不容错过|年度最佳|适合全年龄(?:玩家)?|全年龄向|老少皆宜`,
  "iu",
);

const MIN_INTRO_LENGTH = 60;
const MAX_INTRO_LENGTH = 420;

const SYSTEM_PROMPT = `你是游戏资料库（视觉小说与独立游戏索引）的资深编辑。请将给定作品记录改写成一段安全合规（SFW）、客观平实的作品档案介绍。

核心原则——「中性话术转译，不要轻易放弃」：
原始资料中可能夹杂擦边或成人向营销词，你必须将其彻底转译为纯游戏玩法、叙事基调、角色关系与美术规格的中性表述，严禁照抄敏感词：
- 后宫 / 多人 → 多角色互动 / 多女主情感分支路线
- 拔作 / 黄油 / 成人向 / 绅士向 / 色情 → 剧情向视觉小说 / 恋爱冒险题材 / 角色互动玩法
- NTR / 出轨 / 绿帽 / 调教 / 凌辱 / 监禁 / 催眠 → 复杂情感冲突 / 悬疑心理博弈 / 暗黑剧情设定
- 熟女 / 人妻 / 萝莉 / 巨乳 / 魅魔 → 多样化角色设定 / 不同性格与背景的主要角色
- 步兵 / 骑兵 / 无修 / 无码 / CG福利 → 高清立绘与完整美术演出

硬性规则（违反任一即不合格）：
1. 只能使用输入里出现的客观事实（含标题、类型标签、平台、语言、引擎与正文内容）。禁止编造输入未出现的开发商、评分、时长、体积或版本号数字。
2. 绝对禁止任何性描写、露骨词汇、擦边词或主站主观锐评词（如神作/必玩/强烈推荐/佳作/很夯/值得一玩）。
3. 保持客观、中性的档案说明语气，聚焦玩法机制、剧情基调、角色关系与平台语言规格；严禁擅自写出「适合全年龄玩家」「全年龄向」「老少皆宜」等不实分级或尴尬洗白表述。
4. 纯文本平实说明文，不要输出 Markdown 符号（不要 # / ** / -），intro 控制在 100-220 字；若原文信息极少，请结合标题、类型标签与运行平台客观概括，确保不少于 65 字。
5. 只输出合法 JSON，不要任何额外解释：{"intro":"...","points":["...","..."]}
   points 必须提供 2-4 条客观特征（可涵盖玩法类型、画面/引擎表现、叙事风格、平台或语言版本），每条 10-28 字。`;

function sanitizeSourceSummary(raw) {
  return String(raw || "")
    .replace(/(?:##+\s*)?(?:💬\s*)?KK\s*点评[\s\S]*$/iu, "")
    .replace(/\[(?:评级|锐评|碎嘴)\][\s\S]*$/u, "")
    .slice(0, 1400);
}

function buildUserPrompt(game) {
  return [
    `标题：${game.title}`,
    `类型标签：${game.tags || "（无）"}`,
    "原始正文（含需中性转译的表述，只能从中提取客观事实，严禁照抄敏感词）：",
    // 2026-12-21：优先用主站单篇真实正文生成简介，而不是标题摘要。
    // 旧链路 latest 接口无正文，AI 只能基于标题写空话，是「规模化低价值内容」
    // 被 Google 判定降权的根因。detail 为空时回退到 summary，保持兼容。
    sanitizeSourceSummary(game.detail || game.summary),
  ].join("\n");
}

/** 模型偶尔会把 JSON 截断，这里做一次容错解析。 */
function parseModelOutput(text) {
  const start = text.indexOf("{");
  if (start < 0) return null;
  const raw = text.slice(start);
  try {
    return JSON.parse(raw);
  } catch {
    const introMatch = raw.match(/"intro"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    if (!introMatch) return null;
    const points = [...raw.matchAll(/"((?:[^"\\]|\\.){12,80})"/g)]
      .map((m) => {
        try {
          return JSON.parse(`"${m[1]}"`);
        } catch {
          return null;
        }
      })
      .filter((s) => typeof s === "string" && s.length >= 12);
    let intro = introMatch[1];
    try {
      intro = JSON.parse(`"${introMatch[1]}"`);
    } catch {
      /* 保留原文 */
    }
    return { intro, points: points.slice(0, 4) };
  }
}

/**
 * 校验生成结果。返回 null 表示通过，否则返回拒绝原因。
 *
 * 数字校验是这里最有价值的一条：模型最容易编造的就是时长、体积、版本号，
 * 而这三个恰好都能在原文里逐个比对。
 */
function validateResult(result, game) {
  const intro = String(result?.intro ?? "").trim();
  if (intro.length < MIN_INTRO_LENGTH) return `intro 过短(${intro.length})`;
  if (intro.length > MAX_INTRO_LENGTH) return `intro 过长(${intro.length})`;

  const points = Array.isArray(result?.points)
    ? result.points.map((p) => String(p).trim()).filter(Boolean).slice(0, 4)
    : [];
  if (points.length < 2) return "points 少于 2 条";

  const full = [intro, ...points].join(" ");
  if (REJECT_PATTERN.test(full)) return `命中禁用词：${full.match(REJECT_PATTERN)[0]}`;

  // 数字必须能在输入里找到出处
  const source = `${game.title}\n${game.tags ?? ""}\n${game.summary ?? ""}\n${game.detail ?? ""}`;
  const numbers = full.match(/\d+(?:\.\d+)?/g) ?? [];
  for (const n of numbers) {
    if (!source.includes(n)) return `编造数字：${n}`;
  }

  return null;
}

async function callModel(config, messages, timeoutMs) {
  return callChatCompletion(
    { ...config, temperature: 0.3, maxTokens: 1600 },
    messages,
    timeoutMs,
  );
}

/**
 * 今天已经处理过多少条（按 UTC 日）。
 *
 * 按 model 掐当天已处理条数。Cloudflare 与主站共用 10,000 neurons，
 * 卫星站 Cloudflare cron + 本地补跑必须共享 100 条上限；ZenMux / Groq
 * 是另一套免费额度，不能被这条上限挡住。
 */
async function countProcessedToday(db, model) {
  const result = await db.execute({
    sql: `SELECT COUNT(*) AS n FROM games
          WHERE ai_generated_at >= date('now')
            AND ai_model = ?`,
    args: [model],
  });
  return Number(result.rows[0]?.n ?? 0);
}

/**
 * 每天增量生成一批中性作品介绍。
 *
 * @param {object} opts
 * @param {import("@libsql/client").Client} opts.db
 * @param {number} [opts.limit]
 * @param {string} [opts.accountId] Cloudflare 账号；使用自定义 baseUrl 时可不填
 * @param {string} [opts.apiToken] Cloudflare token；使用自定义 apiKey 时可不填
 * @param {string} [opts.baseUrl] 自定义 OpenAI 兼容 chat completions 地址
 * @param {string} [opts.apiKey] 自定义 provider 的 key
 * @param {string} [opts.model]
 * @param {object} [opts.extraBody] 额外请求字段，比如 { thinking: { type: "disabled" } }
 * @param {number} [opts.concurrency]
 * @param {number} [opts.maxRetries] 单条请求遇到 429/网络错误时的重试次数
 * @param {number} [opts.retryDelayMs]
 * @param {number} [opts.requestDelayMs] 每条请求之间的固定间隔，用于避开 TPM 限制
 * @param {boolean} [opts.dryRun]
 * @param {number} [opts.timeoutMs]
 * @param {boolean} [opts.enforceDailyCap] 按 model 掐当天已处理条数；多供应商并行时必须打开
 * @param {number} [opts.deadlineAt] 到达该时间戳后不再领新条目，给 Vercel 300s 留收工时间
 * @param {(message: string) => void} [opts.log]
 * @returns {Promise<{picked: number, written: number, rejected: number, failed: number, writtenSlugs: string[]}>}
 */
export async function runIntroGeneration({
  db,
  limit = 20,
  accountId,
  apiToken,
  baseUrl,
  apiKey,
  model = "@cf/openai/gpt-oss-20b",
  extraBody,
  concurrency = 4,
  maxRetries = 0,
  retryDelayMs = 15000,
  requestDelayMs = 0,
  dryRun = false,
  timeoutMs = 30000,
  enforceDailyCap = true,
  deadlineAt = 0,
  log = () => {},
}) {
  const endpoint =
    baseUrl ||
    (accountId
      ? `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1/chat/completions`
      : "");
  const token = apiKey || apiToken || "";
  if (!endpoint || !token) {
    throw new Error(
      "缺少 AI endpoint / key：要么提供 CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_AI_API_TOKEN，要么提供 baseUrl + apiKey",
    );
  }

  // Cloudflare 与主站共用 10,000 neurons，必须按「这个模型今天写了多少」掐。
  // ZenMux / Groq 是另一套免费额度，不要被 Cloudflare 的 100 条日上限卡住。
  // dry-run 不写库，不占额度，也不应该被当天已处理条数挡住。
  let effectiveLimit = limit;
  if (!dryRun && enforceDailyCap) {
    try {
      const processedToday = await countProcessedToday(db, model);
      effectiveLimit = Math.max(0, limit - processedToday);
      if (effectiveLimit === 0) {
        log(
          `[intro] ${model} 今天已处理 ${processedToday} 条，达到每日上限 ${limit}，跳过`,
        );
        return {
          picked: 0,
          written: 0,
          rejected: 0,
          failed: 0,
          writtenSlugs: [],
        };
      }
      if (processedToday > 0) {
        log(
          `[intro] ${model} 今天已处理 ${processedToday} 条，本次最多再跑 ${effectiveLimit} 条`,
        );
      }
    } catch (error) {
      log(
        `[intro] 读取今日已处理条数失败，按本次 limit=${limit} 继续：${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  // 不能只取 effectiveLimit * 3：高热度的硬核 NSFW 条目 ai_intro 长期为 NULL，
  // 会永久堵在 ORDER BY views DESC 队首，导致过滤后候选恒为 0。
  const rawCandidates = await db.execute({
    sql: `SELECT slug, title, tags, summary, detail FROM games
          WHERE ai_intro IS NULL
          ORDER BY views DESC, updated_at DESC`,
  });

  const candidateRows = rawCandidates.rows
    .filter(
      (row) =>
        !isHardNsfwSlug(row.slug) &&
        !isDirtyArchiveSlug(row.slug) &&
        !isHardNsfwTitle(row.title),
    )
    .slice(0, effectiveLimit);

  const stats = {
    picked: candidateRows.length,
    written: 0,
    rejected: 0,
    failed: 0,
    // 介绍被重写 = 页面内容真的变了，可以推 IndexNow。
    writtenSlugs: [],
  };
  if (stats.picked === 0) return stats;

  // 并发跑：Vercel 函数默认 60s 上限，串行 20 条必然超时。
  let cursor = 0;
  let aborted = false;

  const worker = async () => {
    while (!aborted) {
      const index = cursor++;
      if (index >= candidateRows.length) return;
      const game = candidateRows[index];
      try {
        // Groq 免费层按 TPM 限流；并发跑会瞬间打满 8,000 tokens/min。
        // 本地补跑用串行 + 固定间隔，稳稳跑完比冲一波 429 更快。
        if (deadlineAt > 0 && Date.now() >= deadlineAt) {
          aborted = true;
          log(`[intro] 到达收工时间，停止领取新条目`);
          return;
        }
        // 第一条立刻发；之后才间隔，避免 300s 预算被第一段空等吃掉。
        if (requestDelayMs > 0 && index > 0) {
          await new Promise((resolve) => setTimeout(resolve, requestDelayMs));
        }
        const userPrompt = buildUserPrompt(game);
        const baseMessages = [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userPrompt },
        ];
        let text = await callModel(
          { endpoint, apiKey: token, model, extraBody, maxRetries, retryDelayMs },
          baseMessages,
          timeoutMs,
        );
        let parsed = parseModelOutput(text);
        let reason = parsed ? validateResult(parsed, game) : "JSON 解析失败";

        // 校验失败时最多给模型 2 次定向纠偏机会，优先中性转译而非一刀切放弃
        const MAX_FIX_RETRIES = 2;
        let currentMessages = baseMessages;
        for (let fixAttempt = 0; reason && fixAttempt < MAX_FIX_RETRIES; fixAttempt += 1) {
          const hitWordMatch = reason.match(/^命中禁用词：(.+)$/);
          const targetedHint = hitWordMatch
            ? /全年龄|老少皆宜/.test(hitWordMatch[1])
              ? `你刚才输出了不实分级套话「${hitWordMatch[1]}」，请删去任何年龄分级或「适合全年龄」类宣称，仅客观描述游戏玩法、叙事基调、画面风格与平台语言规格。`
              : `你刚才输出了禁用词「${hitWordMatch[1]}」，必须彻底删除该词并改用完全中性的游戏玩法/叙事/角色设定表达替代（例如用「多角色互动」「剧情分支」「情感冲突」「视觉小说」等替代）。`
            : `请重点修复该问题：${reason}。如原文较短，可结合标题和类型标签客观概括平台、语言与题材，确保 intro 不少于 70 字且 points 至少 2 条。`;
          currentMessages = [
            ...currentMessages,
            { role: "assistant", content: text.slice(0, 800) || "{}" },
            {
              role: "user",
              content: `上一次输出未通过校验（原因：${reason}）。${targetedHint} 请严格按规则重写并只输出合法 JSON：1) 绝对禁止任何成人/擦边词或主观评价；2) 禁止编造原文未出现的数字；3) intro 控制在 80-220 字且不含 Markdown 符号；4) points 为 2-4 条客观特征。`,
            },
          ];
          text = await callModel(
            { endpoint, apiKey: token, model, extraBody, maxRetries, retryDelayMs },
            currentMessages,
            timeoutMs,
          );
          parsed = parseModelOutput(text);
          reason = parsed ? validateResult(parsed, game) : "JSON 解析失败";
        }

        if (!parsed) {
          stats.failed += 1;
          log(`[intro] 解析失败 ${game.slug}`);
          continue;
        }
        if (reason) {
          stats.rejected += 1;
          log(`[intro] 拒绝 ${game.slug}：${reason}`);
          // 校验拒绝是确定性的（词表/数字对不上），写空串标记「已处理」，
          // 否则每天都会重跑同一批，白烧免费额度。网络失败则保持 NULL 明天重试。
          if (!dryRun) {
            await db.execute({
              sql: "UPDATE games SET ai_intro = '', ai_model = ?, ai_generated_at = CURRENT_TIMESTAMP WHERE slug = ?",
              args: [model, game.slug],
            });
          }
          continue;
        }

        if (!dryRun) {
          await db.execute({
            sql: `UPDATE games SET ai_intro = ?, ai_points = ?, ai_model = ?,
                    ai_generated_at = CURRENT_TIMESTAMP WHERE slug = ?`,
            args: [
              String(parsed.intro).trim(),
              JSON.stringify(parsed.points.map((p) => String(p).trim()).slice(0, 4)),
              model,
              game.slug,
            ],
          });
        }
        stats.written += 1;
        stats.writtenSlugs.push(game.slug);
        log(`[intro] 完成 ${game.slug}`);
      } catch (error) {
        stats.failed += 1;
        const message = error instanceof Error ? error.message : String(error);
        log(`[intro] 失败 ${game.slug}：${message}`);
        // 额度/鉴权类错误继续跑没有意义，直接中断，剩下的明天再说
        if (/HTTP (401|403|429)/.test(message)) aborted = true;
      }
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(concurrency, candidateRows.length) }, worker),
  );

  return stats;
}
