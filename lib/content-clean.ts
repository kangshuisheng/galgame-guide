import {
  HARD_NSFW_PATTERN,
  isBlockedSfwText,
  stripNsfwText,
} from "@/lib/sfw-guard.mjs";

/**
 * 展示层清洗。
 *
 * 上游数据可能携带三类脏内容：
 *   1. 旧链路追加的「攻略解析 | 全结局路线 | 全CG回想解锁」后缀与站外水印；
 *   2. 网盘/体积说明（「【度盘/1.2G】」）；
 *   3. 成人向词汇（统一由 lib/sfw-guard.mjs 拦截与剥离）。
 */

/** 常见标签的大小写/别名归一，避免同一篇里出现 SLG 和 slg 两个。 */
const TAG_ALIASES: Record<string, string> = {
  slg: "SLG",
  rpg: "RPG",
  adv: "ADV",
  avg: "AVG",
  act: "ACT",
  sim: "SIM",
  pc: "PC",
  "pc游戏": "PC",
  windows: "PC",
  android: "安卓",
  安卓: "安卓",
  官中: "官方中文",
  汉化版: "汉化",
  中文版: "中文",
  live2d: "Live2D",
  "2d": "2D",
  "3d": "3D",
  cv: "CV",
};

const MAX_TAGS = 8;
const MAX_TAG_LENGTH = 24;

/** 成人向与污染标签判定。 */
export function isBlockedTag(tag: string): boolean {
  return isBlockedSfwText(tag);
}

/**
 * 按允许集过滤标签并归一别名，去重后最多 8 个。
 */
export function filterTags(tags: string[], allowed: Set<string>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    const trimmed = String(raw ?? "").trim();
    if (!trimmed || trimmed.length > MAX_TAG_LENGTH) continue;
    if (isBlockedTag(trimmed)) continue;

    const key = trimmed.toLocaleLowerCase("zh-CN");
    if (!allowed.has(key)) continue;

    const display = TAG_ALIASES[key] ?? trimmed;
    if (seen.has(display)) continue;
    seen.add(display);
    result.push(display);
    if (result.length >= MAX_TAGS) break;
  }
  return result;
}

/**
 * 去掉旧链路追加的假后缀、站源前缀及成人向词。
 */
export function cleanTitle(title: string): string {
  const stripped = String(title ?? "")
    .replace(/\s*[|｜]?\s*攻略解析\s*[|｜].*$/u, "")
    .replace(/\s*攻略解析.*$/u, "")
    .replace(/\s*[|｜]?\s*全结局路线.*$/u, "")
    .replace(/\s*[|｜]?\s*全CG回想解锁.*$/u, "")
    .replace(/(?:^|\s)(?:TG|PP)(?=\s|$)/giu, " ")
    .replace(/\b\d+(?:\.\d+)?\s*(?:GB|MB|G|M)\b/giu, " ")
    .trim();

  const withoutBlocked = stripNsfwText(stripped);
  return withoutBlocked || "未命名作品";
}

/**
 * 去掉网盘/体积说明与命中黑名单的分句，只留作品本身的客观描述。
 */
export function cleanSummary(summary: string): string {
  const stripped = String(summary ?? "")
    .replace(
      /[【\[]\s*(?:度盘|百度云盘|百度网盘|百度|云盘|夸克|夸克网盘|迅雷|TG|PP)[^】\]]*[】\]]/gu,
      " ",
    )
    .replace(/[【\[]\s*(?:R18|成人向|MMD|VAM)\s*[】\]]/giu, " ")
    .trim();

  const segments = stripped.split(/[/／|｜，,、;；]/u);
  const kept = segments
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0 && !HARD_NSFW_PATTERN.test(segment));

  let text = kept.join(" / ");
  if (text.length < 12) {
    text = stripNsfwText(stripped);
  }
  return text.replace(/\s+/g, " ").replace(/^[\s/／|｜]+|[\s/／|｜]+$/gu, "");
}

/**
 * 清洗后的简介。太短就返回空串，避免制造薄页/重复模板句。
 */
export function buildSummaryText(summary: string): string {
  const cleaned = cleanSummary(summary);
  return cleaned.length >= 20 ? cleaned : "";
}
