/**
 * 作品介绍与评测生成的供应商配置与统一调用器。
 *
 * Cloudflare 与主站共用 10,000 neurons/天，只拿小部分余量（默认 80 条）。
 * ZenMux / Groq / OpenRouter 是独立免费额度；DeepSeek 作付费兜底。
 */

export const INTRO_PROVIDERS = [
  "cloudflare",
  "gemini",
  "zenmux",
  "groq",
  "openrouter",
  "deepseek",
];

export const FREE_NON_CF_PROVIDERS = ["gemini", "zenmux", "groq", "openrouter"];

export const REVIEW_PROVIDER_ORDER = [
  "gemini",
  "deepseek",
  "zenmux",
  "groq",
  "openrouter",
  "cloudflare",
];

export function isIntroProvider(value) {
  return INTRO_PROVIDERS.includes(value);
}

function normalizeChatCompletionsUrl(raw, fallback) {
  const base = String(raw || fallback || "").trim().replace(/\/+$/, "");
  if (!base) return "";
  if (base.endsWith("/chat/completions")) return base;
  return `${base}/chat/completions`;
}

/**
 * 解析单个 AI provider 配置。未配置 key 时返回 `{ error }`。
 * @param {string} [name]
 */
export function resolveIntroProvider(name) {
  const provider = String(name ?? process.env.INTRO_AI_PROVIDER ?? "cloudflare")
    .trim()
    .toLowerCase();

  if (provider === "gemini") {
    const apiKey = process.env.GEMINI_API_KEY ?? "";
    if (!apiKey) return { error: "gemini 模式缺少 GEMINI_API_KEY" };
    return {
      name: "gemini",
      label: "Google AI Studio Gemini",
      limit: Number(process.env.CRON_INTRO_GEMINI_LIMIT ?? 100),
      config: {
        baseUrl: normalizeChatCompletionsUrl(
          process.env.GEMINI_BASE_URL,
          "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
        ),
        apiKey,
        model: process.env.GEMINI_MODEL ?? "gemini-2.5-flash-lite",
        extraBody: {},
        concurrency: Number(process.env.CRON_INTRO_GEMINI_CONCURRENCY ?? 2),
        requestDelayMs: Number(process.env.CRON_INTRO_GEMINI_DELAY_MS ?? 2500),
        maxRetries: 2,
        retryDelayMs: 12000,
        timeoutMs: 30000,
      },
    };
  }

  if (provider === "zenmux") {
    const apiKey = process.env.ZENMUX_API_KEY ?? "";
    if (!apiKey) return { error: "zenmux 模式缺少 ZENMUX_API_KEY" };
    return {
      name: "zenmux",
      label: "ZenMux GLM-4.7 Flash",
      limit: Number(process.env.CRON_INTRO_ZENMUX_LIMIT ?? 60),
      config: {
        baseUrl: normalizeChatCompletionsUrl(
          process.env.ZENMUX_BASE_URL,
          "https://zenmux.ai/api/v1/chat/completions",
        ),
        apiKey,
        model: process.env.ZENMUX_MODEL ?? "z-ai/glm-4.7-flash-free",
        extraBody: { thinking: { type: "disabled" } },
        concurrency: Number(process.env.CRON_INTRO_ZENMUX_CONCURRENCY ?? 1),
        maxRetries: 1,
        retryDelayMs: 8000,
        timeoutMs: 25000,
      },
    };
  }

  if (provider === "groq") {
    const apiKey = process.env.GROQ_API_KEY ?? "";
    if (!apiKey) return { error: "groq 模式缺少 GROQ_API_KEY" };
    return {
      name: "groq",
      label: "Groq gpt-oss-20b",
      // 免费层大约 8,000 TPM；串行 + 6.5s 间隔，300s 里大约 40 条。
      limit: Number(process.env.CRON_INTRO_GROQ_LIMIT ?? 40),
      config: {
        baseUrl: normalizeChatCompletionsUrl(
          process.env.GROQ_BASE_URL,
          "https://api.groq.com/openai/v1/chat/completions",
        ),
        apiKey,
        model: process.env.GROQ_MODEL ?? "openai/gpt-oss-20b",
        extraBody: { reasoning_effort: "low" },
        concurrency: 1,
        requestDelayMs: Number(process.env.CRON_INTRO_GROQ_DELAY_MS ?? 6500),
        maxRetries: 1,
        retryDelayMs: 5000,
        timeoutMs: 20000,
      },
    };
  }

  if (provider === "openrouter") {
    const apiKey =
      process.env.OPENROUTER_API_KEY || process.env.AI_FALLBACK_API_KEY || "";
    if (!apiKey) return { error: "openrouter 模式缺少 OPENROUTER_API_KEY" };
    return {
      name: "openrouter",
      label: "OpenRouter Free",
      limit: Number(process.env.CRON_INTRO_OPENROUTER_LIMIT ?? 40),
      config: {
        baseUrl: normalizeChatCompletionsUrl(
          process.env.OPENROUTER_BASE_URL ?? process.env.AI_FALLBACK_BASE_URL,
          "https://openrouter.ai/api/v1/chat/completions",
        ),
        apiKey,
        model:
          process.env.OPENROUTER_MODEL ??
          "nvidia/nemotron-3-ultra-550b-a55b:free",
        extraBody: {},
        concurrency: 1,
        requestDelayMs: Number(
          process.env.CRON_INTRO_OPENROUTER_DELAY_MS ?? 3000,
        ),
        maxRetries: 1,
        retryDelayMs: 6000,
        timeoutMs: 35000,
      },
    };
  }

  if (provider === "deepseek") {
    const apiKey = process.env.DEEPSEEK_API_KEY ?? "";
    if (!apiKey) return { error: "deepseek 模式缺少 DEEPSEEK_API_KEY" };
    return {
      name: "deepseek",
      label: "DeepSeek Chat",
      limit: Number(process.env.CRON_INTRO_DEEPSEEK_LIMIT ?? 30),
      config: {
        baseUrl: normalizeChatCompletionsUrl(
          process.env.DEEPSEEK_BASE_URL,
          "https://api.deepseek.com/chat/completions",
        ),
        apiKey,
        model: process.env.DEEPSEEK_MODEL ?? "deepseek-chat",
        extraBody: {},
        concurrency: 2,
        maxRetries: 1,
        retryDelayMs: 5000,
        timeoutMs: 25000,
      },
    };
  }

  if (provider !== "cloudflare") {
    return { error: `不支持的 INTRO_AI_PROVIDER=${provider}` };
  }

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID ?? "";
  const apiToken = process.env.CLOUDFLARE_AI_API_TOKEN ?? "";
  if (!accountId || !apiToken) {
    return {
      error: "cloudflare 模式缺少 CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_AI_API_TOKEN",
    };
  }
  return {
    name: "cloudflare",
    label: "Cloudflare gpt-oss-20b",
    // 约 1,680 neurons，占账号日额度约 17%，给主站留足余量。
    limit: Number(process.env.CRON_INTRO_LIMIT ?? 80),
    config: {
      accountId,
      apiToken,
      model: process.env.CLOUDFLARE_AI_MODEL ?? "@cf/openai/gpt-oss-20b",
      concurrency: Number(process.env.CRON_INTRO_CONCURRENCY ?? 4),
      maxRetries: 0,
      timeoutMs: 30000,
    },
  };
}

export function resolveEndpointAndKey(config) {
  const endpoint =
    config.baseUrl ||
    (config.accountId
      ? `https://api.cloudflare.com/client/v4/accounts/${config.accountId}/ai/v1/chat/completions`
      : "");
  const token = config.apiKey || config.apiToken || "";
  return { endpoint, token };
}

export function listConfiguredProviders(order = INTRO_PROVIDERS) {
  const list = [];
  for (const name of order) {
    const resolved = resolveIntroProvider(name);
    if (!("error" in resolved)) {
      list.push({
        name: resolved.name,
        label: resolved.label,
        limit: resolved.limit,
        model: resolved.config.model,
      });
    }
  }
  return list;
}

/**
 * 统一的 OpenAI 兼容 Chat Completions 调用器（含超时与 429 重试）。
 */
export async function callChatCompletion(
  {
    endpoint,
    apiKey,
    model,
    extraBody,
    maxRetries = 0,
    retryDelayMs = 15000,
    temperature = 0.3,
    maxTokens = 1600,
  },
  messages,
  timeoutMs = 30000,
) {
  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const bodyPayload = {
        model,
        messages,
        temperature,
        max_tokens: maxTokens,
        ...(extraBody !== undefined ? extraBody : { reasoning_effort: "low" }),
      };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(bodyPayload),
        signal: controller.signal,
      });
      if (res.status === 429 && attempt < maxRetries) {
        lastError = new Error(`HTTP 429: ${(await res.text()).slice(0, 200)}`);
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
        continue;
      }
      if (!res.ok) {
        const body = (await res.text()).slice(0, 200);
        throw new Error(`HTTP ${res.status}: ${body}`);
      }
      const json = await res.json();
      return json.choices?.[0]?.message?.content ?? "";
    } catch (error) {
      if (error?.name === "AbortError" || attempt >= maxRetries) throw error;
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError ?? new Error("AI request failed");
}
