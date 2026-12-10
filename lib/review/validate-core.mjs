/**
 * 评测数据质量与 100% SFW 校验器。
 * 被 CLI（scripts/review/validate.mjs）与定时自动生成任务（lib/review/generator.mjs）共用。
 */

export const BLOCKED_REVIEW_PATTERN =
  /(绅士|成人|r18|nsfw|hentai|18禁|色情|黄油|里番|肉番|ntr|寝取|后宫|巨乳|爆乳|贫乳|福利姬|裸体|裸照|性交|性爱|做爱|口交|足交|乳交|中出|内射|射精|精液|自慰|乱交|露出|调教|催眠|痴汉|无码|无修正|拔作|触手|强暴|强奸|轮奸|人妻|熟女|幼女|萝莉|正太|肉便器|肛|偷拍|捆绑|性福|bdsm)/iu;

export const SCORE_KEYS = ["story", "characters", "music", "art", "system"];

export function reviewTextOf(review) {
  return [
    review?.verdict ?? "",
    ...(Array.isArray(review?.highlights) ? review.highlights : []),
    ...(Array.isArray(review?.issues) ? review.issues : []),
    review?.audience ?? "",
    ...(Array.isArray(review?.body) ? review.body : []),
  ].join("");
}

/**
 * 校验单条评测记录，返回错误原因列表（空数组即通过）。
 * @param {Record<string, any>} review
 * @returns {string[]}
 */
export function validateReviewEntry(review) {
  const errors = [];
  const id = review?.slug || "(missing slug)";
  if (!review?.slug) errors.push(`${id}: missing slug`);

  for (const field of ["title", "developer", "reviewTitle", "verdict", "audience"]) {
    if (!String(review?.[field] ?? "").trim()) errors.push(`${id}: missing ${field}`);
  }
  if (!Array.isArray(review?.highlights) || review.highlights.length < 3) {
    errors.push(`${id}: highlights must have at least 3 items`);
  }
  if (!Array.isArray(review?.issues) || review.issues.length < 2) {
    errors.push(`${id}: issues must have at least 2 items`);
  }
  if (!Array.isArray(review?.similar) || review.similar.length < 3) {
    errors.push(`${id}: similar must have at least 3 items`);
  }
  if (!Array.isArray(review?.faq) || review.faq.length < 3) {
    errors.push(`${id}: faq must have at least 3 items`);
  }
  if (!Array.isArray(review?.body) || review.body.length < 3) {
    errors.push(`${id}: body must have at least 3 paragraphs`);
  }
  if (typeof review?.overall !== "number" || review.overall < 0 || review.overall > 10) {
    errors.push(`${id}: overall must be 0-10`);
  }
  for (const key of SCORE_KEYS) {
    const value = review?.scores?.[key];
    if (typeof value !== "number" || value < 0 || value > 10) {
      errors.push(`${id}: score ${key} must be 0-10`);
    }
  }

  const content = reviewTextOf(review);
  if (content.length < 500 || content.length > 800) {
    errors.push(`${id}: review text length ${content.length}, expected 500-800`);
  }
  const fullText = [
    review?.title ?? "",
    review?.reviewTitle ?? "",
    review?.summary ?? "",
    content,
    ...(Array.isArray(review?.faq)
      ? review.faq.flatMap((q) => [q?.question ?? "", q?.answer ?? ""])
      : []),
  ].join(" ");
  const match = fullText.match(BLOCKED_REVIEW_PATTERN);
  if (match) errors.push(`${id}: contains blocked word "${match[0]}"`);

  return errors;
}

/**
 * 校验评测集合（供 data/review-pilot.json 静态检查）。
 * @param {Array<Record<string, any>>} reviews
 * @param {{ minCount?: number }} [options]
 */
export function validateReviewCollection(reviews, { minCount = 10 } = {}) {
  const errors = [];
  const slugs = new Set();

  for (const review of reviews) {
    const id = review?.slug || "(missing slug)";
    if (review?.slug && slugs.has(review.slug)) {
      errors.push(`${id}: duplicate slug`);
    }
    if (review?.slug) slugs.add(review.slug);
    errors.push(...validateReviewEntry(review));
  }

  if (reviews.length < minCount) {
    errors.push(`expected at least ${minCount} reviews, got ${reviews.length}`);
  }

  return errors;
}
