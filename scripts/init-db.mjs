import nextEnv from "@next/env";
import { createClient } from "@libsql/client";

const { loadEnvConfig } = nextEnv;
const projectRoot = process.cwd();
loadEnvConfig(projectRoot);

const config = {
  dbUrl: process.env.TURSO_DATABASE_URL,
  dbToken: process.env.TURSO_AUTH_TOKEN,
};

if (!config.dbUrl) {
  console.error("TURSO_DATABASE_URL is not set. Init aborted.");
  process.exit(1);
}

const db = createClient({
  url: config.dbUrl,
  authToken: config.dbToken,
});

async function main() {
  console.log("[DB] Initializing database tables...");

  // Create games table
  console.log("[DB] Creating 'games' table...");
  await db.execute(`
    CREATE TABLE IF NOT EXISTS games (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      summary TEXT,
      cover TEXT,
      tags TEXT,
      download TEXT,
      download_label TEXT,
      views INTEGER DEFAULT 0,
      source_id TEXT,
      source_hash TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      published_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  console.log("[DB] Creating indexes for 'games'...");
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_games_slug ON games(slug)`);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_games_views ON games(views DESC)`);

  // 2026-12-21：主站真实正文与结构化元数据。用 ALTER 而非重建，保护既有 5,122 行。
  // libsql/Turso 不支持 IF NOT EXISTS 列，靠 PRAGMA 探测避免重复加列报错。
  const columns = await db.execute("PRAGMA table_info(games)");
  const existing = new Set(columns.rows.map((r) => String(r.name)));
  if (!existing.has("detail")) {
    await db.execute("ALTER TABLE games ADD COLUMN detail TEXT");
    console.log("[DB] Added games.detail");
  }
  if (!existing.has("metadata")) {
    await db.execute("ALTER TABLE games ADD COLUMN metadata TEXT");
    console.log("[DB] Added games.metadata");
  }

  // guides 表已于 2026-10-31 删除：3,818 行全部是 provider=fallback-batch、
  // model=rich-template 的 AI 生成内容，应用从未读取过。站点定位也从「攻略站」
  // 改成「作品资料库」，不再有生成攻略的环节，所以这里也不再建表。

  // Create slug redirects table
  console.log("[DB] Creating 'slug_redirects' table...");
  await db.execute(`
    CREATE TABLE IF NOT EXISTS slug_redirects (
      old_slug TEXT PRIMARY KEY,
      new_slug TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_slug_redirects_new ON slug_redirects(new_slug)`);

  console.log("[DB] Database initialization complete.");
}

main().catch((err) => {
  console.error("[DB] Initialization failed:", err);
  process.exit(1);
});
