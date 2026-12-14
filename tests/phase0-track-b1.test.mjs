import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { afterEach, describe, it } from "node:test";
import { pathToFileURL } from "node:url";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const base = path.resolve(process.cwd(), specifier.slice(2));
      for (const ext of ["", ".ts", ".tsx", ".mjs", ".js"]) {
        const candidate = `${base}${ext}`;
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return nextResolve(pathToFileURL(candidate).href, context);
        }
      }
    }
    return nextResolve(specifier, context);
  },
});

const {
  REVIEW_PROVIDER_ORDER,
  resolveEndpointAndKey,
  resolveIntroProvider,
} = await import("../lib/intro/providers.mjs");
const {
  generateGuideWithChain,
  runGuideGeneration,
  validateGuidePayload,
} = await import("../lib/guide/generator.mjs");
const {
  isBlockedSfwText,
  isDirtyArchiveSlug,
  isHardNsfwSlug,
  isHardNsfwTitle,
} = await import("../lib/sfw-guard.mjs");
const { REJECT_PATTERN } = await import("../lib/intro/engine.mjs");
const friendLinksModule = await import("../lib/friend-links.ts");

const ENV_KEYS = [
  "GEMINI_API_KEY",
  "GEMINI_MODEL",
  "GEMINI_BASE_URL",
  "DEEPSEEK_API_KEY",
  "DEEPSEEK_MODEL",
  "DEEPSEEK_BASE_URL",
  "ZENMUX_API_KEY",
  "GROQ_API_KEY",
  "OPENROUTER_API_KEY",
  "AI_FALLBACK_API_KEY",
  "CLOUDFLARE_ACCOUNT_ID",
  "CLOUDFLARE_AI_API_TOKEN",
  "GROWTH_BRAIN_API_URL",
  "GROWTH_BRAIN_API_KEY",
  "AGENT_API_KEY",
  "GROWTH_BRAIN_CRON_SECRET",
  "KRZACG_CRON_SECRET",
  "FRIEND_LINKS_URL",
  "FRIEND_LINKS_KEY",
];

const ORIGINAL_ENV = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
const ORIGINAL_FETCH = globalThis.fetch;

function resetEnv() {
  for (const key of ENV_KEYS) {
    if (ORIGINAL_ENV[key] === undefined) delete process.env[key];
    else process.env[key] = ORIGINAL_ENV[key];
  }
}

function clearProviderEnv() {
  for (const key of ENV_KEYS) {
    delete process.env[key];
  }
}

afterEach(() => {
  resetEnv();
  globalThis.fetch = ORIGINAL_FETCH;
});

function buildValidGuideJson(overrides = {}) {
  return JSON.stringify({
    slug: "locale-emulator-fix",
    title: "Windows 视觉小说文字乱码与转区排查指南",
    summary:
      "针对日系视觉小说在简体中文 Windows 环境下启动乱码、字体缺失与路径报错问题，提供可一步复现的转区与运行库检查方案。",
    category: "troubleshoot",
    sections: [
      {
        heading: "确认乱码来源与系统编码",
        paragraphs: [
          "多数经典日系视觉小说采用 Shift-JIS 编码读取脚本与资源文件名，在简体中文区域下直接启动容易出现菜单文字错位或弹窗乱码。",
          "动手排查前先确认压缩包已完整解压到纯英文短路径，避免多层中文目录叠加干扰程序读取脚本。",
        ],
      },
      {
        heading: "使用单程序转区工具运行",
        paragraphs: [
          "推荐使用 Locale Emulator 等轻量转区工具，右键主程序选择日文环境启动，无需修改整台电脑的系统区域设置。",
          "如果切换区域后依旧黑屏或无声，继续核对 DirectX 与 Visual C++ 常用运行库是否安装完整。",
        ],
      },
    ],
    faq: [
      {
        question: "转区后字体发虚或错位怎么办？",
        answer:
          "可在游戏内置选项中切换日文或中文字体，并关闭高 DPI 缩放覆盖后重新启动验证效果。",
      },
      {
        question: "需要修改 Windows 整个系统的区域设置吗？",
        answer:
          "一般不需要，使用单程序转区工具只对当前启动的游戏进程生效，不会影响其他日常软件。",
      },
    ],
    ...overrides,
  });
}

describe("lib/intro/providers.mjs", () => {
  it("puts gemini first in REVIEW_PROVIDER_ORDER ahead of deepseek", () => {
    assert.deepEqual(REVIEW_PROVIDER_ORDER, [
      "gemini",
      "deepseek",
      "zenmux",
      "groq",
      "openrouter",
      "cloudflare",
    ]);
  });

  it("defaults GEMINI_MODEL to gemini-2.5-flash-lite and respects env override", () => {
    clearProviderEnv();
    const missing = resolveIntroProvider("gemini");
    assert.ok("error" in missing);

    process.env.GEMINI_API_KEY = "test-gemini-key";
    const resolvedDefault = resolveIntroProvider("gemini");
    assert.ok(!("error" in resolvedDefault));
    assert.equal(resolvedDefault.config.model, "gemini-2.5-flash-lite");

    const { endpoint, token } = resolveEndpointAndKey(resolvedDefault.config);
    assert.equal(
      endpoint,
      "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    );
    assert.equal(token, "test-gemini-key");

    process.env.GEMINI_MODEL = "gemini-2.5-flash";
    const resolvedOverride = resolveIntroProvider("gemini");
    assert.ok(!("error" in resolvedOverride));
    assert.equal(resolvedOverride.config.model, "gemini-2.5-flash");
  });
});

describe("lib/guide/generator.mjs", () => {
  it("validateGuidePayload safely handles null/non-object input", () => {
    const res = validateGuidePayload(null);
    assert.ok(Array.isArray(res.errors));
    assert.ok(res.errors.length > 0);
    assert.equal(res.normalized, null);
  });

  it("skips unconfigured gemini and falls back cleanly to deepseek with proper chat messages", async () => {
    clearProviderEnv();
    process.env.DEEPSEEK_API_KEY = "test-deepseek-key";

    const calls = [];
    globalThis.fetch = async (url, init) => {
      calls.push({ url: String(url), init, body: JSON.parse(String(init.body)) });
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: buildValidGuideJson() } }],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    };

    const result = await generateGuideWithChain(
      "视觉小说 乱码",
      "Windows 转区排障",
      () => {},
      { maxRetries: 0, retryDelayMs: 0 },
    );

    assert.ok(result, "expected guide generation to succeed via deepseek");
    assert.equal(result.provider, "deepseek");
    assert.equal(result.model, "deepseek-chat");
    assert.equal(result.guide.slug, "locale-emulator-fix");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://api.deepseek.com/chat/completions");
    assert.equal(calls[0].init.headers.authorization, "Bearer test-deepseek-key");
    assert.equal(calls[0].body.messages.length, 2);
    assert.equal(calls[0].body.messages[0].role, "system");
    assert.equal(calls[0].body.messages[1].role, "user");
  });

  it("tries gemini first and falls back to deepseek when gemini fails", async () => {
    clearProviderEnv();
    process.env.GEMINI_API_KEY = "test-gemini-key";
    process.env.DEEPSEEK_API_KEY = "test-deepseek-key";

    const calledUrls = [];
    globalThis.fetch = async (url) => {
      calledUrls.push(String(url));
      if (String(url).includes("generativelanguage.googleapis.com")) {
        return new Response("upstream unavailable", { status: 503 });
      }
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: `\`\`\`json\n${buildValidGuideJson()}\n\`\`\`` } }],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    };

    const logs = [];
    const result = await generateGuideWithChain(
      "KRKR2 乱码",
      "",
      (msg) => logs.push(msg),
      { maxRetries: 0, retryDelayMs: 0 },
    );

    assert.ok(result);
    assert.equal(result.provider, "deepseek");
    assert.equal(calledUrls.length, 2);
    assert.ok(calledUrls[0].includes("generativelanguage.googleapis.com"));
    assert.ok(calledUrls[1].includes("api.deepseek.com"));
    assert.ok(logs.some((l) => l.includes("gemini 调用失败")));
  });

  it("runs runGuideGeneration in dryRun mode end-to-end without DB writes", async () => {
    clearProviderEnv();
    process.env.GEMINI_API_KEY = "test-gemini-key";
    process.env.GROWTH_BRAIN_API_URL = "https://mock.growth.local";
    process.env.GROWTH_BRAIN_API_KEY = "mock-agent-key";

    const dbCalls = [];
    const mockDb = {
      async execute(stmt) {
        const sql = typeof stmt === "string" ? stmt : stmt.sql;
        dbCalls.push(sql);
        if (sql.includes("SELECT slug, source_keyword")) {
          return { rows: [] };
        }
        return { rows: [] };
      },
    };

    globalThis.fetch = async (url) => {
      const target = String(url);
      if (target.includes("/api/agent/v1/growth/dispatch")) {
        return new Response(
          JSON.stringify({
            items: [{ keyword: "视觉小说转区乱码", suggested_title: "Windows 转区指南" }],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (target.includes("generativelanguage.googleapis.com")) {
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: buildValidGuideJson() } }],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      throw new Error(`Unexpected fetch URL: ${target}`);
    };

    const stats = await runGuideGeneration({
      db: mockDb,
      limit: 1,
      dryRun: true,
    });

    assert.equal(stats.dryRun, true);
    assert.equal(stats.dispatchedCount, 1);
    assert.equal(stats.picked, 1);
    assert.equal(stats.written, 1);
    assert.equal(stats.failed, 0);
    assert.equal(stats.writtenGuides[0].provider, "gemini");
    assert.equal(stats.writtenGuides[0].model, "gemini-2.5-flash-lite");
    assert.ok(!dbCalls.some((sql) => sql.includes("INSERT INTO guide_articles")));
  });
});

describe("lib/sfw-guard.mjs and lib/intro/engine.mjs", () => {
  it("blocks Cosplay, 3D creator, and adult creator-platform terms without false-positiving legit VN titles", () => {
    const blockedSamples = [
      "修女Cosplay合集",
      "人气Coser精选",
      "私房写真集打包",
      "3dessjeez-pack-01",
      "2guys-render-demo",
      "3guys-studio-pack",
      "Patreon 限定更新",
      "OnlyFans 精选",
      "Fansly 订阅合集",
      "推特福利日常",
      "网红定制合集",
      "网黄资源包",
    ];
    for (const sample of blockedSamples) {
      assert.equal(
        isHardNsfwTitle(sample) || isHardNsfwSlug(sample) || isBlockedSfwText(sample),
        true,
        `expected "${sample}" to be blocked`,
      );
    }

    const safeVnTitles = [
      "圣堂修女与星辰之歌",
      "夏色写真部的日常记录",
      "CLANNAD 官方中文版",
      "千恋万花 PC 中文",
    ];
    for (const safe of safeVnTitles) {
      assert.equal(isHardNsfwTitle(safe), false, `expected "${safe}" to be allowed`);
      assert.equal(isBlockedSfwText(safe), false, `expected "${safe}" text to be allowed`);
    }
  });

  it("identifies legacy dirty TG archive slugs via isDirtyArchiveSlug", () => {
    const dirtySlugs = [
      "title-tg-500mb-a1b2c3",
      "tg-1.2gb-a1b2c3",
      "pack-tg-800m",
      "archive-tg-2g-999999",
      "work-v1-tg-a1b2c3",
      "work-v2-1-tg-pack-a1b2c3",
    ];
    for (const slug of dirtySlugs) {
      assert.equal(isDirtyArchiveSlug(slug), true, `expected "${slug}" to be flagged dirty`);
    }

    const cleanSlugs = [
      "clannad-123456",
      "steins-gate-0-abcdef",
      "fate-v2-123456",
      "tg-chronicle-123456",
      "",
    ];
    for (const slug of cleanSlugs) {
      assert.equal(isDirtyArchiveSlug(slug), false, `expected "${slug}" to be clean`);
    }
  });

  it("rejects awkward false all-ages phrasing in intro REJECT_PATTERN", () => {
    assert.equal(REJECT_PATTERN.test("本作是一款适合全年龄玩家的视觉小说。"), true);
    assert.equal(REJECT_PATTERN.test("整体画风温馨，属于全年龄向剧情作品。"), true);
    assert.equal(REJECT_PATTERN.test("内容轻松，老少皆宜。"), true);
    assert.equal(
      REJECT_PATTERN.test("本作是一款校园悬疑题材视觉小说，支持简体中文与多结局分支。"),
      false,
    );
  });
});

describe("lib/friend-links.ts", () => {
  it("blocks krzacg.net, krzacg.com, krzacg.cc, and krzvv.com in BLOCKED_FRIEND_HOSTS", () => {
    assert.ok(friendLinksModule.BLOCKED_FRIEND_HOSTS.includes("krzacg.net"));
    assert.ok(friendLinksModule.BLOCKED_FRIEND_HOSTS.includes("krzacg.com"));

    assert.equal(
      friendLinksModule.isAllowedSfwFriendLink("KrzACG", "https://krzacg.net"),
      false,
    );
    assert.equal(
      friendLinksModule.isAllowedSfwFriendLink("KrzACG 状态", "https://krzacg.net/status"),
      false,
    );
    assert.equal(
      friendLinksModule.isAllowedSfwFriendLink("Sub", "https://sub.krzacg.net/"),
      false,
    );
    assert.equal(
      friendLinksModule.isAllowedSfwFriendLink("Main", "https://www.krzacg.com"),
      false,
    );
    assert.equal(
      friendLinksModule.isAllowedSfwFriendLink("Mirror", "https://www.krzacg.cc"),
      false,
    );
    assert.equal(
      friendLinksModule.isAllowedSfwFriendLink("Old", "https://www.krzvv.com"),
      false,
    );
    assert.equal(
      friendLinksModule.isAllowedSfwFriendLink("HTTP", "http://krznav.com"),
      false,
    );
    assert.equal(
      friendLinksModule.isAllowedSfwFriendLink("KRZNAV 网站导航", "https://krznav.com"),
      true,
    );
  });

  it("ships only KRZNAV in FRIEND_LINKS with updated description and strips krzacg.* from remote KV", async () => {
    assert.equal(friendLinksModule.FRIEND_LINKS.length, 1);
    assert.equal(friendLinksModule.FRIEND_LINKS[0].url, "https://krznav.com");
    assert.equal(
      friendLinksModule.FRIEND_LINKS[0].description,
      "ACG 二次元与 AI 工具导航",
    );
    assert.ok(!friendLinksModule.FRIEND_LINKS[0].description.includes("Web3"));

    process.env.FRIEND_LINKS_URL = "https://mock-kv.local";
    process.env.FRIEND_LINKS_KEY = "mock-read-key";

    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          heading: "相关站点",
          links: [
            { name: "KrzACG 官网入口", url: "https://krzacg.net" },
            { name: "KrzACG 运行状态", url: "https://krzacg.net/status" },
            { name: "KrzACG 主站", url: "https://www.krzacg.com" },
            {
              name: "KRZNAV 网站导航",
              url: "https://krznav.com",
              description: "ACG 二次元与 AI 工具导航",
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );

    const resolved = await friendLinksModule.getFriendLinks();
    assert.equal(resolved.links.length, 1);
    assert.equal(resolved.links[0].url, "https://krznav.com");
  });
});
