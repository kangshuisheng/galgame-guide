import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { validateReviewCollection } from "../../lib/review/validate-core.mjs";

const dataPath = join(process.cwd(), "data", "review-pilot.json");
const data = JSON.parse(await readFile(dataPath, "utf8"));
const reviews = Array.isArray(data.reviews) ? data.reviews : [];

const errors = validateReviewCollection(reviews, { minCount: 10 });

if (errors.length > 0) {
  console.error("[review] Validation failed:");
  for (const error of errors) console.error(" -", error);
  process.exit(1);
}

console.log(`[review] Validation passed: ${reviews.length} reviews.`);
