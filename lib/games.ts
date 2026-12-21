import { cache } from "react";
import { db } from "./db";
import {
  buildSummaryText,
  cleanTitle,
  filterTags,
  isBlockedTag,
  stripMarkdownFormatting,
} from "@/lib/content-clean";
import {
  isBlockedSfwText,
  isDirtyArchiveSlug,
  isHardNsfwSlug,
  isHardNsfwTitle,
} from "@/lib/sfw-guard.mjs";
import type { GameMetadata, GameRecord } from "@/lib/types/game";

type RawRow = Record<string, unknown>;

function parseTags(raw: unknown): string[] {
  const text = String(raw ?? "[]");
  try {
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed.map((item) => String(item)) : [];
  } catch {
    return text.split(",");
  }
}

/** 解析主站结构化元数据；只保留非空字符串，避免脏 JSON 进页面。 */
function parseMetadata(raw: unknown): GameMetadata | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(String(raw));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const result: GameMetadata = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === "string" && value.trim()) result[key] = value.trim();
      else if (typeof value === "number") result[key] = String(value);
    }
    return Object.keys(result).length > 0 ? result : null;
  } catch {
    return null;
  }
}

/**
 * 标签允许集 = 全库高频词的前 300 个，再交给成人词黑名单剔除。
 *
 * 为什么还要频率门槛：全库 3,809 个 distinct 标签，纯黑名单挡不住长尾里的
 * 成人词（实测漏掉 `BBC` 这类只出现一两次的缩写）。高频词天然是类型/平台/语言
 * 这类结构化标签，长尾则多是系列名和杂项，砍掉既降风险也不损失信息。
 * 用运行时统计而不是硬编码清单：上游每天同步，词表会变。
 */
const TAG_FREQUENCY_LIMIT = 300;

function buildAllowedTags(tagLists: string[][]): Set<string> {
  const counts = new Map<string, number>();
  for (const list of tagLists) {
    for (const tag of list) {
      const key = tag.trim().toLocaleLowerCase("zh-CN");
      if (!key) continue;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  const top = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, TAG_FREQUENCY_LIMIT)
    .map(([key]) => key);
  return new Set(top.filter((key) => !isBlockedTag(key)));
}

// 清洗放在这里而不是写库层：Vercel Cron 每天重新灌一遍上游数据，
// 在数据库里洗一次第二天就被覆盖回去了。
const mapRowToGame = (row: RawRow, allowedTags: Set<string>): GameRecord => {
  const title = cleanTitle(String(row.title || ""));
  return {
    sourceId: String(row.source_id || ""),
    slug: String(row.slug || ""),
    title,
    tags: filterTags(parseTags(row.tags), allowedTags),
    summary: buildSummaryText(String(row.summary || "")),
    views: Number(row.views || 0),
    createdAt: String(row.created_at || ""),
    updatedAt: String(row.updated_at || ""),
    sourceHash: String(row.source_hash || ""),
    aiIntro: parseAiIntro(row.ai_intro),
    aiPoints: parseAiPoints(row.ai_points),
    aiGeneratedAt: row.ai_generated_at ? String(row.ai_generated_at) : null,
    // 真实正文读取层清洗：SFW 黑名单逐句过滤，与 summary 共用同一套逻辑，
    // 上游哪天被污染也不会把成人词漏进 100% SFW 的卫星站。
    detail: row.detail ? buildSummaryText(String(row.detail)) || null : null,
    metadata: parseMetadata(row.metadata),
  };
};

/**
 * 读取层再校验一次 AI 介绍。
 *
 * 生成端（lib/intro/engine.mjs）已经卡过黑名单，但那是历史某一版词表的结果；
 * 词表更新后，旧数据可能带着当时漏掉的词。这里命中就直接弃用、回退到原始简介，
 * 页面不会因为一条脏数据整页变成成人内容页。
 */
function parseAiIntro(raw: unknown): string | null {
  const text = stripMarkdownFormatting(String(raw ?? ""));
  if (text.length < 40) return null;
  if (isBlockedSfwText(text)) return null;
  return text;
}

function parseAiPoints(raw: unknown): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(String(raw));
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => String(item).trim())
      .filter((item) => item.length > 0 && !isBlockedSfwText(item))
      .slice(0, 4);
  } catch {
    return [];
  }
}

/**
 * 严格 SFW 索引门禁：仅已经过 AI 中性改写（aiIntro >= 60 且通过最新 SFW 黑名单）的
 * 作品页允许被搜索引擎索引及进入 sitemap.xml；未润色的原始主站简介统一 noindex, follow，
 * 避免原始文本与主站雷同或携带漏网敏感表述污染新域权重。
 */
export function isGameIndexable(game: GameRecord): boolean {
  return Boolean(game.aiIntro && game.aiIntro.length >= 60);
}

const ASCII_REGEX = /^[\x00-\x7F]+$/;

function isAsciiSlug(slug: string): boolean {
  return ASCII_REGEX.test(slug);
}

function pickCanonicalGame(games: GameRecord[]): GameRecord {
  // Prefer ASCII slugs, then latest updatedAt, then latest createdAt.
  const sorted = [...games].sort((a, b) => {
    const aAscii = isAsciiSlug(a.slug) ? 1 : 0;
    const bAscii = isAsciiSlug(b.slug) ? 1 : 0;
    if (aAscii !== bAscii) return bAscii - aAscii;
    const ua = new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    if (ua !== 0) return ua;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
  return sorted[0];
}

function dedupeBySourceId(games: GameRecord[]): GameRecord[] {
  const groups = new Map<string, GameRecord[]>();
  for (const game of games) {
    const key = game.sourceId || game.slug;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(game);
  }
  return [...groups.values()].map(pickCanonicalGame);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Turso free tier databases sleep when idle; the first connection can take
// several seconds to cold-start. Retry with backoff so build-time prerender
// (homepage, sitemap) doesn't silently render with empty data.
const safeQuery = async <T>(
  fn: () => Promise<T>,
  fallback: T,
  label: string,
  maxAttempts = 3
): Promise<T> => {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (attempt === maxAttempts) {
        console.error(`[DB] ${label} failed after ${maxAttempts} attempts:`, (err as Error).message);
        return fallback;
      }
      console.warn(
        `[DB] ${label} attempt ${attempt}/${maxAttempts} failed: ${(err as Error).message}. Retrying in ${attempt}s...`
      );
      await sleep(attempt * 1000);
    }
  }
  return fallback;
};

/**
 * 全库读取的进程内缓存。
 *
 * 为什么必须有这一层：每个作品页渲染都要拉全表（3,876 行、约 5.8MB）——
 * 标签允许集要按全库词频算，相似条目要在全库里比对。React 的 `cache()` 只在
 * 单个请求内去重，所以此前**每个请求都独立扫一遍全表**，2026-11-01 实测
 * 生产 TTFB 2.7–4.3 秒、`x-vercel-cache: MISS`，Bing 因此报「爬取容量有限」。
 *
 * 不用 `unstable_cache`：它依赖 Vercel Data Cache，构建期不可用，而构建期
 * 预渲染上千个页面正是最需要它的地方——没有这层缓存，每个页面都要独立扫一遍
 * 全表，构建会拖到几十分钟。
 *
 * TTL 取 5 分钟：页面本身的 ISR 窗口是 24h，缓存再长也只是让 cron 的
 * revalidatePath 多等一会儿，没有收益。
 */
const ALL_GAMES_TTL_MS = 5 * 60 * 1000;

interface GamesCacheEntry {
  at: number;
  value: GameRecord[];
  bySlug: Map<string, GameRecord>;
  updatedMs: Map<string, number>;
  searchIndex: Map<string, string>;
}

const gamesGlobal = globalThis as typeof globalThis & {
  __sskcheGamesCache?: GamesCacheEntry | null;
  __sskcheGamesInFlight?: Promise<GamesCacheEntry> | null;
};

function buildCacheEntry(games: GameRecord[]): GamesCacheEntry {
  const bySlug = new Map<string, GameRecord>();
  const updatedMs = new Map<string, number>();
  const searchIndex = new Map<string, string>();
  for (const game of games) {
    bySlug.set(game.slug, game);
    const ms = Date.parse(game.updatedAt);
    updatedMs.set(game.slug, Number.isFinite(ms) ? ms : 0);
    searchIndex.set(
      game.slug,
      [game.title, game.aiIntro ?? "", game.summary, ...game.tags]
        .join("\n")
        .toLocaleLowerCase("zh-CN"),
    );
  }
  return {
    at: Date.now(),
    value: games,
    bySlug,
    updatedMs,
    searchIndex,
  };
}

export function invalidateGamesCache() {
  gamesGlobal.__sskcheGamesCache = null;
}

const getGamesCacheEntry = cache(async (): Promise<GamesCacheEntry> => {
  const cached = gamesGlobal.__sskcheGamesCache;
  if (cached && Date.now() - cached.at < ALL_GAMES_TTL_MS) {
    return cached;
  }
  // 并发请求共用同一次扫描，避免冷启动时几十个请求同时打库
  if (gamesGlobal.__sskcheGamesInFlight) return gamesGlobal.__sskcheGamesInFlight;

  gamesGlobal.__sskcheGamesInFlight = safeQuery(
    async () => {
      const result = await db.execute(
        "SELECT source_id, slug, title, summary, tags, views, created_at, updated_at, source_hash, ai_intro, ai_points, ai_generated_at, detail, metadata FROM games ORDER BY published_at DESC",
      );
      const cleanRows = result.rows.filter(
        (row) =>
          !isHardNsfwSlug(row.slug) &&
          !isDirtyArchiveSlug(row.slug) &&
          !isHardNsfwTitle(row.title),
      );
      const allowedTags = buildAllowedTags(cleanRows.map((row) => parseTags(row.tags)));
      const games = cleanRows.map((row) => mapRowToGame(row, allowedTags));
      return dedupeBySourceId(games);
    },
    [],
    "getAllGames"
  ).then((value) => {
    gamesGlobal.__sskcheGamesInFlight = null;
    // 空结果基本只有一种原因：数据库冷启动或网络抖动。
    // 缓存它会让整站空 5 分钟，所以宁可返回上一份旧数据。
    if (value.length === 0) {
      return gamesGlobal.__sskcheGamesCache ?? buildCacheEntry([]);
    }
    const entry = buildCacheEntry(value);
    gamesGlobal.__sskcheGamesCache = entry;
    return entry;
  });

  return gamesGlobal.__sskcheGamesInFlight;
});

export const getAllGames = cache(async (): Promise<GameRecord[]> => {
  const entry = await getGamesCacheEntry();
  return entry.value;
});

export const getRecentSlugs = cache(async (limit = 200): Promise<string[]> => {
  return safeQuery(
    async () => {
      const games = await getAllGames();
      return games.slice(0, limit).map((game) => game.slug);
    },
    [],
    "getRecentSlugs"
  );
});

export const getAllSlugs = cache(async (): Promise<string[]> => {
  return safeQuery(
    async () => {
      const games = await getAllGames();
      return games.map((game) => game.slug);
    },
    [],
    "getAllSlugs"
  );
});

export const getGamesPaginated = cache(
  async (page = 1, pageSize = 48): Promise<GameRecord[]> => {
    return safeQuery(
      async () => {
        const games = await getAllGames();
        const offset = (page - 1) * pageSize;
        return games.slice(offset, offset + pageSize);
      },
      [],
      "getGamesPaginated"
    );
  }
);

export const getGamesCount = cache(async (): Promise<number> => {
  return safeQuery(
    async () => {
      const games = await getAllGames();
      return games.length;
    },
    0,
    "getGamesCount"
  );
});

export type CatalogSort = "latest" | "popular" | "title";

export const findGames = cache(
  async ({
    query = "",
    tag = "",
    sort = "latest",
    page = 1,
    pageSize = 48,
  }: {
    query?: string;
    tag?: string;
    sort?: CatalogSort;
    page?: number;
    pageSize?: number;
  }): Promise<{ games: GameRecord[]; total: number }> => {
    const normalizedQuery = query.trim().toLocaleLowerCase("zh-CN");
    const normalizedTag = tag.trim().toLocaleLowerCase("zh-CN");
    const entry = await getGamesCacheEntry();
    const filtered = entry.value.filter((game) => {
      if (normalizedTag) {
        const hasTag = game.tags.some(
          (item) => item.toLocaleLowerCase("zh-CN") === normalizedTag,
        );
        if (!hasTag) return false;
      }
      if (!normalizedQuery) return true;
      const haystack = entry.searchIndex.get(game.slug) ?? "";
      return haystack.includes(normalizedQuery);
    });

    filtered.sort((a, b) => {
      if (sort === "popular") return b.views - a.views;
      if (sort === "title") return a.title.localeCompare(b.title, "zh-CN");
      return (entry.updatedMs.get(b.slug) ?? 0) - (entry.updatedMs.get(a.slug) ?? 0);
    });

    const safePage = Math.max(1, page);
    const offset = (safePage - 1) * pageSize;
    return {
      games: filtered.slice(offset, offset + pageSize),
      total: filtered.length,
    };
  },
);

export const getTopTags = cache(async (limit = 16) => {
  const counts = new Map<string, number>();
  const games = await getAllGames();
  for (const game of games) {
    for (const tag of new Set(game.tags.map((item) => item.trim()).filter(Boolean))) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-CN"))
    .slice(0, limit)
    .map(([name, count]) => ({ name, count }));
});

export const getFeaturedGames = cache(async (limit = 9): Promise<GameRecord[]> => {
  return safeQuery(
    async () => {
      const games = await getAllGames();
      return [...games].sort((a, b) => b.views - a.views).slice(0, limit);
    },
    [],
    "getFeaturedGames"
  );
});

export const getGameBySlug = cache(async (slug: string): Promise<GameRecord | null> => {
  return safeQuery(
    async () => {
      const entry = await getGamesCacheEntry();
      return entry.bySlug.get(slug) ?? null;
    },
    null,
    `getGameBySlug(${slug})`
  );
});
