import { cache } from "react";

import { siteConfig } from "@/lib/config";

export type CollectionTone = "coral" | "mint" | "butter" | "pink" | "ink";

export interface CollectionCardItem {
  slug: string;
  sourceSlug: string;
  title: string;
  line: string;
  fit: string;
  tags: string[];
  tone: CollectionTone;
  count: number;
  updatedAt: string;
  index: string;
}

interface LabelMeta {
  slug: string;
  title: string;
  line: string;
  fit: string;
  tags: string[];
  tone: CollectionTone;
  fallbackCount: number;
}

const NSFW_WORDS =
  /绅游|绅士|黄油|拔作|里番|成人|18禁|R18|NTR|后宫|色情|H游戏|肉番|无修/gi;

export function sanitizeSfwText(value: string): string {
  return String(value ?? "")
    .replace(NSFW_WORDS, "")
    .replace(/[·、,，|]{2,}/g, "·")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * 严格 SFW 文案白名单：key 是主站合集原始 slug，页面永不输出原生标题或成人信号词。
 */
const COLLECTION_LABELS: Record<string, LabelMeta> = {
  "电脑后宫游戏推荐": {
    slug: "pc-hougong",
    title: "PC 恋爱养成精选",
    line: "多女主 · 恋爱养成",
    fit: "适合喜欢多女主与恋爱养成的玩家",
    tags: ["多女主", "恋爱养成", "PC"],
    tone: "coral",
    fallbackCount: 30,
  },
  "PC-动态CG游戏推荐": {
    slug: "pc-dongtai-cg",
    title: "PC 动态 CG 精选",
    line: "动态立绘 · 画面向",
    fit: "适合在意画面与动态演出的玩家",
    tags: ["动态立绘", "画面向", "PC"],
    tone: "pink",
    fallbackCount: 30,
  },
  "电脑NTR游戏推荐": {
    slug: "pc-ntr",
    title: "PC 剧情向精选",
    line: "重剧情 · 长流程",
    fit: "适合能接受复杂情感题材的玩家",
    tags: ["重剧情", "长流程", "PC"],
    tone: "ink",
    fallbackCount: 30,
  },
  "PC-ADV游戏推荐": {
    slug: "pc-adv",
    title: "PC ADV 视觉小说",
    line: "文字冒险 · 剧情向",
    fit: "适合喜欢文字冒险与多结局的玩家",
    tags: ["ADV", "视觉小说", "剧情向"],
    tone: "butter",
    fallbackCount: 30,
  },
  "电脑RPG游戏推荐": {
    slug: "pc-rpg",
    title: "PC 角色扮演精选",
    line: "RPG · 长流程",
    fit: "适合喜欢角色成长与长流程的玩家",
    tags: ["RPG", "长流程", "PC"],
    tone: "mint",
    fallbackCount: 30,
  },
  "PC-SLG游戏推荐": {
    slug: "pc-slg",
    title: "PC 策略模拟精选",
    line: "SLG · 慢节奏经营",
    fit: "适合喜欢慢节奏经营与策略的玩家",
    tags: ["SLG", "经营", "慢节奏"],
    tone: "coral",
    fallbackCount: 30,
  },
  "汉化Galgame推荐": {
    slug: "hanhua-galgame",
    title: "汉化 Galgame 精选",
    line: "全中文 · 免日语",
    fit: "适合只想玩中文版的玩家",
    tags: ["汉化", "全中文", "Galgame"],
    tone: "mint",
    fallbackCount: 30,
  },
  "电脑Galgame下载": {
    slug: "pc-galgame",
    title: "PC Galgame 精选",
    line: "Windows 直接运行",
    fit: "适合第一次接触 Galgame 的玩家",
    tags: ["PC", "Windows", "入门"],
    tone: "butter",
    fallbackCount: 30,
  },
  "汉化绅游推荐": {
    slug: "hanhua-shenyou",
    title: "汉化中文作品精选",
    line: "全中文 · 免日语",
    fit: "适合需要完整中文支持的玩家",
    tags: ["汉化", "中文", "完整中文"],
    tone: "pink",
    fallbackCount: 30,
  },
  "Galgame推荐": {
    slug: "galgame-tuijian",
    title: "Galgame 热门推荐",
    line: "高人气 · 每周更新",
    fit: "适合想先玩热门作品的玩家",
    tags: ["热门", "高人气", "更新快"],
    tone: "coral",
    fallbackCount: 30,
  },
  "黄油推荐": {
    slug: "huangyou-tuijian",
    title: "高人气作品精选",
    line: "人气最高",
    fit: "适合喜欢高人气作品的玩家",
    tags: ["高人气", "精选", "热门"],
    tone: "butter",
    fallbackCount: 30,
  },
  "绅游推荐": {
    slug: "shenyou-tuijian",
    title: "口碑佳作精选",
    line: "玩家评分高",
    fit: "适合看重玩家评分的玩家",
    tags: ["口碑", "高评分", "精选"],
    tone: "mint",
    fallbackCount: 30,
  },
  "PC黄油推荐": {
    slug: "pc-huangyou",
    title: "PC 高人气精选",
    line: "Windows 直接运行",
    fit: "适合使用 Windows 的玩家",
    tags: ["PC", "Windows", "高人气"],
    tone: "ink",
    fallbackCount: 25,
  },
  "安卓绅游推荐": {
    slug: "android-shenyou",
    title: "安卓手机精选",
    line: "手机可直接运行",
    fit: "适合使用安卓手机的玩家",
    tags: ["安卓", "手机", "直接运行"],
    tone: "pink",
    fallbackCount: 25,
  },
};

const SLUG_TO_SOURCE = new Map<string, string>(
  Object.entries(COLLECTION_LABELS).map(([sourceSlug, meta]) => [meta.slug, sourceSlug]),
);

export function resolveCollectionSourceSlug(slug: string): string | null {
  return SLUG_TO_SOURCE.get(slug) ?? null;
}

const FALLBACK_UPDATED = "2026-12-03";

const FALLBACK_COLLECTIONS: CollectionCardItem[] = Object.entries(COLLECTION_LABELS).map(
  ([sourceSlug, meta], index) => ({
    slug: meta.slug,
    sourceSlug,
    title: meta.title,
    line: meta.line,
    fit: meta.fit,
    tags: meta.tags,
    tone: meta.tone,
    count: meta.fallbackCount,
    updatedAt: FALLBACK_UPDATED,
    index: String(index + 1).padStart(2, "0"),
  }),
);

interface RemoteCollectionApiItem {
  slug?: string;
  posts?: unknown[];
  updated_at?: string;
}

function resolveCollectionsApiUrl(): string {
  try {
    const parsed = new URL(siteConfig.sourceApiUrl);
    return `${parsed.origin}/api/collections?limit=50`;
  } catch {
    return "https://service.krzacg.com/api/collections?limit=50";
  }
}

export const getCollections = cache(async (): Promise<{
  items: CollectionCardItem[];
  totalWorks: number;
}> => {
  try {
    const res = await fetch(resolveCollectionsApiUrl(), {
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json()) as { items?: RemoteCollectionApiItem[] };
    const rawItems = Array.isArray(body?.items) ? body.items : [];

    const matched: Omit<CollectionCardItem, "index">[] = [];
    for (const item of rawItems) {
      const sourceSlug = String(item?.slug ?? "");
      const meta = COLLECTION_LABELS[sourceSlug];
      if (!meta) continue;
      matched.push({
        slug: meta.slug,
        sourceSlug,
        title: meta.title,
        line: meta.line,
        fit: meta.fit,
        tags: meta.tags,
        tone: meta.tone,
        count: Array.isArray(item.posts) ? item.posts.length : meta.fallbackCount,
        updatedAt: String(item.updated_at ?? FALLBACK_UPDATED).slice(0, 10) || FALLBACK_UPDATED,
      });
    }

    if (matched.length === 0) {
      return {
        items: FALLBACK_COLLECTIONS,
        totalWorks: FALLBACK_COLLECTIONS.reduce((sum, c) => sum + c.count, 0),
      };
    }

    matched.sort((a, b) => b.count - a.count);
    const items: CollectionCardItem[] = matched.map((item, idx) => ({
      ...item,
      index: String(idx + 1).padStart(2, "0"),
    }));
    return {
      items,
      totalWorks: items.reduce((sum, c) => sum + c.count, 0),
    };
  } catch {
    return {
      items: FALLBACK_COLLECTIONS,
      totalWorks: FALLBACK_COLLECTIONS.reduce((sum, c) => sum + c.count, 0),
    };
  }
});

export const COLLECTION_FAQS: Array<[string, string]> = [
  [
    "Galgame 合集推荐是什么？",
    "按年度、评分、汉化与平台整理的 Galgame 榜单索引，每张卡片对应一个方向，点开可以看完整作品清单。",
  ],
  [
    "榜单按什么标准选？",
    "参考发售年份、玩家评分、汉化情况与可运行平台定期复核；具体作品的收录以对应清单页为准。",
  ],
  [
    "为什么有些作品只有 PC 版？",
    "部分作品只发行过 PC 版本，没有移动端或主机移植。卡片上的平台标签可以帮你先做筛选。",
  ],
  [
    "怎么判断一款作品适不适合自己？",
    "先看题材和玩法标签，再看语言和平台，也可以先回本站资料库查作品信息或翻喵评看评测结论。",
  ],
  [
    "为什么点开后是另一个站点？",
    "本站只整理榜单索引与作品资料，不存游戏文件。点开完整清单会跳转到对应的资源清单页。",
  ],
];
