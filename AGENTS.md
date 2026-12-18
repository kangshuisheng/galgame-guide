# galgame-guide — Agent Rules

## 关键事实

- 技术栈：Next.js 16 (App Router) + React 19 + Tailwind CSS v4 + Turso/libSQL（`@libsql/client`）。
- 生产域 `sskche.com`（2026-12 迁自旧域 `galgame.krzvv.com`）部署在 `46.250.228.163`（Coolify Docker standalone），走 Cloudflare 橙云 **Full (strict)**。
- **AI 边界**：旧版 AI 攻略链路已删除，不要重新引入；目前仅保留作品简介生成脚本 `/api/cron/generate-intro`（Cloudflare / 本机 `intro:gen:zenmux` & `intro:gen:groq`），运行时不依赖 AI 密钥。

## 验证命令

```bash
pnpm lint && pnpm test
# 发版或改路由/页面结构时加跑：
pnpm build
```

## 关键约束（代码或编译期不报错的坑）

- **Tailwind v4 写法**：CSS 变量必须注册在 `@theme inline` 后用命名 utility，或用 `(--var)` 语法；禁止 `[--var]` 旧写法，因为会生成非法 CSS 且 `lint`/`tsc` 均不报错。
- **数据库写入键**：`games` 表以 `source_id` 为唯一索引（`idx_games_source_id`），同步时按 `source_id` 原地更新并保持 `slug` 稳定，不要改回用 `slug` 当冲突键。
- **内容与收录策略**：`pnpm build` 仅构建页面，不做数据同步；日常增量同步由 Coolify Scheduled Task 每日 03:00 调容器内网 `http://127.0.0.1:3000/api/cron/sync-content` 完成；`CRON_SECRET` 必须走 `Authorization: Bearer`。作品档案页保持 `noindex, follow`。
- **Cloudflare 防护禁忌**：保持 `fight_mode=false`（Free 版 BFM 会误杀 Bingbot 与国内手机访客）与 `ai_bots_protection=block` 关闭（会改写 `robots.txt`），由自定义 WAF 规则拦截恶意爬虫并豁免 `cf.client.bot`。
- 遵守工作区根目录 `../AGENTS.md`：本地验证通过后直接暂存本次改动 `commit` / `push` 并检查 CI。
