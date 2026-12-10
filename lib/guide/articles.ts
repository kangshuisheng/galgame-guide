import { cache } from "react";

import { db } from "@/lib/db";
import { isBlockedSfwText, isHardNsfwSlug } from "@/lib/sfw-guard.mjs";

export interface GuideSection {
  heading: string;
  paragraphs: string[];
}

export interface GuideFaq {
  question: string;
  answer: string;
}

export interface GuideArticleRecord {
  slug: string;
  title: string;
  summary: string;
  category: "emulator" | "download" | "troubleshoot" | "sites" | "roundup";
  sourceKeyword?: string | null;
  sections: GuideSection[];
  faq: GuideFaq[];
  publishedAt: string;
  updatedAt: string;
}

const GUIDE_CACHE_TTL_MS = 5 * 60 * 1000;

interface GuideCacheState {
  all: GuideArticleRecord[] | null;
  expiresAt: number;
  tableEnsured: boolean;
}

const globalCacheHost = globalThis as typeof globalThis & {
  __sskcheGuideCache?: GuideCacheState;
};

function getCacheState(): GuideCacheState {
  if (!globalCacheHost.__sskcheGuideCache) {
    globalCacheHost.__sskcheGuideCache = {
      all: null,
      expiresAt: 0,
      tableEnsured: false,
    };
  }
  return globalCacheHost.__sskcheGuideCache;
}

export function invalidateGuidesCache() {
  const state = getCacheState();
  state.all = null;
  state.expiresAt = 0;
}

/**
 * 内置首批常青 SFW 教程种子（对应跨站雷达 Top 2 高频刚需词：模拟器、网盘解压与乱码）。
 * 即使 Turso 尚未跑定时生成，/guide/[slug] 也有高质量常青内容可索引。
 */
export const BUILTIN_GUIDE_ARTICLES: GuideArticleRecord[] = [
  {
    slug: "android-emulator-guide",
    title: "手机运行视觉小说与 Galgame 常见模拟器入门指南（KRKR2 / JoiPlay / ONS）",
    summary:
      "梳理手机端体验电脑向视觉小说与 RPG 作品的主流运行方案：KRKR2、JoiPlay、ONScripter 与 Tyranor 各自适配的引擎类型、准备步骤与常见排障要点。",
    category: "emulator",
    sourceKeyword: "模拟器",
    sections: [
      {
        heading: "先看引擎，再选运行工具",
        paragraphs: [
          "手机端能否直接运行一部视觉小说，核心取决于作品本身采用的开发引擎，而不是文件体积大小。盲目安装不对应的模拟器，最常见的结果就是打开后找不到启动文件或直接闪退。",
          "在下载前，建议先打开作品资料页核对引擎标识与目录结构：如果文件夹内出现 data.xp3 或 .xp3 后缀文件，通常是吉里吉里（Kirikiri）引擎；若包含 Game.exe、www 目录或 .rpgproject 结构，多半属于 RPG Maker 系列；带有 .rpa 归档的则是 Ren'Py 引擎。",
        ],
      },
      {
        heading: "四类常见移动端工具分工",
        paragraphs: [
          "1. Kirikiroid2（KRKR2）：专为吉里吉里 2 引擎打造，启动时直接选择作品目录下的 data.xp3 即可。遇到文字乱码或字体缺失时，可在设置中切换系统字体渲染。",
          "2. JoiPlay 及其插件包：主打 RPG Maker（MV/MZ/VX/XP）、Ren'Py 与 HTML 类作品。安装主程序后，务必配套安装对应引擎插件，否则导入后无法识别启动入口。",
          "3. ONScripter / Mine：面向早年经典的 ONS 脚本移植作品，通常目录内带有 nscript.dat 与 arc.nsa 文件，对老设备兼容性极佳。",
          "4. 原生 Android 直装版：部分重制版与多平台作品已提供官方或社区封装的原生安装包，无需额外模拟器，体验最省心。",
        ],
      },
      {
        heading: "导入与启动前的 3 个检查项",
        paragraphs: [
          "第一，务必将压缩包完全解压到独立的英文或纯数字路径（例如 /Games/vn01），避免多层中文嵌套目录导致模拟器读取失败。",
          "第二，确认手机剩余存储空间至少为压缩包体积的 2.5 倍，防止解压中途文件损坏引发黑屏或缺失立绘。",
          "第三，如在 JoiPlay 中遇到贴图黑块或脚本报错，先检查是否安装了与主程序版本号一致的引擎插件，并在设置中关闭实验性硬件加速选项。",
        ],
      },
    ],
    faq: [
      {
        question: "iOS 手机可以用 KRKR2 或 JoiPlay 吗？",
        answer:
          "KRKR2 与 JoiPlay 主要面向 Android 生态。iOS 端一般建议优先选择上架 App Store 的官方移植版、浏览器云串流电脑桌面（如 Moonlight / Parsec）或支持 Web 端运行的作品。",
      },
      {
        question: "导入后提示找不到启动脚本怎么办？",
        answer:
          "通常是目录多套了一层或选错了模拟器类型。打开文件夹确认核心文件后缀（.xp3 / .rpa / Game.exe）后，再核对所选工具是否支持该引擎。",
      },
      {
        question: "手机玩视觉小说存档怎么备份？",
        answer:
          "多数模拟器会在作品根目录的 save 或 savedata 文件夹里保存进度，更换手机或重装工具前，只需将该目录整体拷贝备份即可。",
      },
    ],
    publishedAt: "2026-12-10T10:00:00.000Z",
    updatedAt: "2026-12-10T10:00:00.000Z",
  },
  {
    slug: "download-extract-troubleshoot",
    title: "视觉小说资源下载、分卷解压与乱码转区排查指南",
    summary:
      "针对视觉小说与单机作品常见的网盘限速、分卷压缩包解压报错、Windows 启动文字乱码以及缺少运行库等问题，提供一步到位的排查清单。",
    category: "troubleshoot",
    sourceKeyword: "百度网盘",
    sections: [
      {
        heading: "分卷压缩包怎么正确解压",
        paragraphs: [
          "体积较大的作品常被拆分为 .7z.001 / .7z.002 或 .part1.rar / .part2.rar 等分卷格式。解压前必须确保所有分卷全部下载完整、文件大小无异常，并放在同一个文件夹内。",
          "解压时只需要右键点击第一个分卷（001 或 part1），使用 7-Zip、Bandizip 或 WinRAR 执行解压即可，不要逐个单独打开后面的分卷。如果提示密码错误，先核对是否夹带了首尾空格，再确认是否需要切换纯英文路径重试。",
        ],
      },
      {
        heading: "Windows 启动文字乱码与转区设置",
        paragraphs: [
          "大量经典日系视觉小说在简体中文 Windows 环境下直接双击运行，容易出现菜单乱码、字体错位或报错退出，根源在于系统非 Unicode 区域编码与原程序预期不一致。",
          "最轻量的解决方式是使用 Locale Emulator（LE）等单程序转区工具：安装后右键主程序选择「以日文环境运行」，无需修改整台电脑的系统区域，也不会影响其他日常软件。",
        ],
      },
      {
        heading: "黑屏、无声或闪退的常见修复顺序",
        paragraphs: [
          "1. 检查路径纯度：把作品目录移到不含特殊符号与过长层级的路径下（如 D:\\VisualNovels\\Title）。",
          "2. 补齐基础运行库：确认系统已安装 DirectX 9/11 运行库与 Microsoft Visual C++ 常用合集，很多老引擎依赖这些动态链接库渲染立绘与播放视频。",
          "3. 核对片头视频解码：若一进开场动画就黑屏闪退，多半是缺少系统编解码器（如 LAV Filters）或在游戏设置中关闭硬件视频加速即可恢复正常。",
        ],
      },
    ],
    faq: [
      {
        question: "手机端解压老是提示文件损坏怎么办？",
        answer:
          "建议优先使用 ZArchiver 解压 7z/rar 分卷，并确保文件不是在网盘 App 内直接在线解压（在线解压极易触发校验异常或文件截断）。",
      },
      {
        question: "解压后没有看到主程序 exe 怎么办？",
        answer:
          "首先检查是否被杀毒软件误隔离，其次确认该包是否为纯补丁包、存档包或面向特定模拟器的数据文件（如 .xp3）。",
      },
      {
        question: "下载前怎么避免下错版本？",
        answer:
          "下载前先核对三项信息：运行平台（PC / Android / Switch）、语言版本（官中 / 民间汉化 / 日文原版）以及是否需要额外补丁或运行环境。",
      },
    ],
    publishedAt: "2026-12-10T10:00:00.000Z",
    updatedAt: "2026-12-10T10:00:00.000Z",
  },
];

export async function ensureGuideArticlesTable() {
  const state = getCacheState();
  if (state.tableEnsured) return;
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
  await db.execute(
    `CREATE INDEX IF NOT EXISTS idx_guide_articles_status_updated ON guide_articles(status, updated_at DESC)`,
  );
  state.tableEnsured = true;
}

function parseJsonArray<T>(raw: unknown): T[] {
  try {
    const parsed = JSON.parse(String(raw ?? "[]"));
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function isCleanGuideRecord(record: GuideArticleRecord): boolean {
  if (isHardNsfwSlug(record.slug)) return false;
  if (isBlockedSfwText(record.title) || isBlockedSfwText(record.summary)) {
    return false;
  }
  for (const sec of record.sections) {
    if (isBlockedSfwText(sec.heading)) return false;
    if (sec.paragraphs.some((p) => isBlockedSfwText(p))) return false;
  }
  for (const f of record.faq) {
    if (isBlockedSfwText(f.question) || isBlockedSfwText(f.answer)) {
      return false;
    }
  }
  return true;
}

function mapRow(row: Record<string, unknown>): GuideArticleRecord | null {
  const slug = String(row.slug ?? "").trim();
  const title = String(row.title ?? "").trim();
  const summary = String(row.summary ?? "").trim();
  if (!slug || !title || !summary) return null;

  const rawCat = String(row.category ?? "troubleshoot");
  const category = (
    ["emulator", "download", "troubleshoot", "sites", "roundup"].includes(rawCat)
      ? rawCat
      : "troubleshoot"
  ) as GuideArticleRecord["category"];

  const record: GuideArticleRecord = {
    slug,
    title,
    summary,
    category,
    sourceKeyword: row.source_keyword ? String(row.source_keyword) : null,
    sections: parseJsonArray<GuideSection>(row.sections_json),
    faq: parseJsonArray<GuideFaq>(row.faq_json),
    publishedAt: String(row.published_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
  return isCleanGuideRecord(record) ? record : null;
}

export const getAllGuideArticles = cache(async (): Promise<GuideArticleRecord[]> => {
  const state = getCacheState();
  if (state.all && Date.now() < state.expiresAt) {
    return state.all;
  }

  const bySlug = new Map<string, GuideArticleRecord>();
  for (const seed of BUILTIN_GUIDE_ARTICLES) {
    if (isCleanGuideRecord(seed)) bySlug.set(seed.slug, seed);
  }

  try {
    await ensureGuideArticlesTable();
    const res = await db.execute(
      `SELECT slug, title, summary, category, source_keyword, sections_json, faq_json, published_at, updated_at
       FROM guide_articles
       WHERE status = 'published'
       ORDER BY updated_at DESC`,
    );
    for (const row of res.rows) {
      const mapped = mapRow(row as unknown as Record<string, unknown>);
      if (mapped) bySlug.set(mapped.slug, mapped);
    }
  } catch (err) {
    console.warn("[guides] failed to load DB guides, using builtin seeds:", err);
  }

  const merged = Array.from(bySlug.values()).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
  state.all = merged;
  state.expiresAt = Date.now() + GUIDE_CACHE_TTL_MS;
  return merged;
});

export const getGuideArticleBySlug = cache(
  async (slug: string): Promise<GuideArticleRecord | null> => {
    const clean = slug.trim();
    if (!clean || isHardNsfwSlug(clean)) return null;
    const all = await getAllGuideArticles();
    return all.find((item) => item.slug === clean) ?? null;
  },
);
