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
 * 剥离上游原文中的 Markdown 标记、主站点评区、资源表格与敏感词句，
 * 还原成干净、可分段渲染的纯文本说明。
 */
export function stripMarkdownFormatting(input: string): string {
  return String(input ?? "")
    .replace(/\r\n?/g, "\n")
    // 1. 截断主站专属点评段（KK 点评 / [评级] / [锐评]）
    .replace(/(?:##+\s*)?(?:💬\s*)?KK\s*点评[\s\S]*$/iu, "")
    .replace(/\[(?:评级|锐评|碎嘴)\][\s\S]*$/u, "")
    // 2. 移除主站 Markdown 资源信息表整段（单行展平与多行都覆盖）
    .replace(/##+\s*(?:📋\s*)?资源信息[\s\S]*?(?=##+|$)/gu, "\n\n")
    // 3. 移除残留 Markdown 表格行（如 `| 项目 | 内容 | | :--- | :--- |`）
    .replace(/\|[^|\n]*\|(?:\s*\|[^|\n]*\|)+/g, " ")
    .replace(/\|?\s*:?-{3,}:?\s*\|?/g, " ")
    // 4. 将常见小节标题（## 🎮 游戏介绍 / ## ✨ 亮点 / ## ⚠️ 注意 等）转成段落分隔
    .replace(
      /##+\s*(?:[\p{Emoji_Presentation}\p{Extended_Pictographic}]\uFE0F?\s*)?(?:游戏介绍|作品介绍|剧情简介|玩法特点|亮点|特色|注意|注意事项|说明|简介|背景)\s*/gu,
      "\n\n",
    )
    // 5. 移除剩余任意 Markdown 标题井号
    .replace(/(?:^|\s)#{1,6}\s+/g, "\n\n")
    // 6. 还原 Markdown 链接、加粗、斜体、行内代码、引用符
    .replace(/!\[[^\]]*\]\([^)]+\)/g, " ")
    .replace(/\[([^\]]+)\]\((?:https?:\/\/[^)]+)\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/(?:^|\n)\s*>\s*/g, "\n")
    // 7. 将列表项前缀转为换行（兼容单行展平里的 ` - 文本`）
    .replace(/(?:^|\n)\s*[-*•]\s+/g, "\n")
    .replace(/\s+-\s+(?=[\u4e00-\u9fffA-Za-z0-9])/g, "\n")
    // 8. 清理残留星号、品牌水印与网盘/体积标注
    .replace(/[*_~]+/g, "")
    .replace(/(?:KrzACG|K站)/giu, "")
    .replace(
      /[【\[]\s*(?:度盘|百度云盘|百度网盘|百度|云盘|夸克|夸克网盘|迅雷|TG|PP)[^】\]]*[】\]]/gu,
      " ",
    )
    .replace(/[【\[]\s*(?:R18|成人向|MMD|VAM)\s*[】\]]/giu, " ")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * 去掉 Markdown 语法、网盘说明与命中黑名单的句子，只留作品本身的干净客观段落。
 */
export function cleanSummary(summary: string): string {
  const plain = stripMarkdownFormatting(summary);
  if (!plain) return "";

  const rawParagraphs = plain
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const cleanParagraphs: string[] = [];
  for (const para of rawParagraphs) {
    // 按完整句末标点切分，保留可读的自然句，仅过滤命中黑名单的句子
    const sentences = para.match(/[^。！？!?]+[。！？!?]?/gu) ?? [para];
    const safeSentences = sentences
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && !HARD_NSFW_PATTERN.test(s));
    const joined = safeSentences.join("").trim();
    if (joined.length >= 8) {
      cleanParagraphs.push(joined);
    }
  }

  let text = cleanParagraphs.join("\n\n");
  if (text.length < 20) {
    text = stripNsfwText(plain);
  }
  return text.replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * 清洗后的简介。太短就返回空串，避免制造薄页/重复模板句。
 */
export function buildSummaryText(summary: string): string {
  const cleaned = cleanSummary(summary);
  return cleaned.length >= 20 ? cleaned : "";
}

/**
 * 将简介按空行/换行拆分为可供页面分段渲染的段落数组。
 */
export function splitParagraphs(text: string): string[] {
  return String(text ?? "")
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}
