# galgame-guide — Agent Rules

- 技术栈：Next.js 16 (App Router) + React 19 + Tailwind CSS v4 + Turso/libSQL；生产域 `sskche.com` 部署于 VPS 46（Coolify Docker standalone），走 Cloudflare 橙云 Full (strict)。拓扑查 `../krz-ops/inventory/*.yaml`。
- **AI 边界**：旧版 AI 攻略链路已退役，勿重新引入；仅保留作品简介脚本 `/api/cron/generate-intro`，运行时不依赖 AI 密钥。
- **验证命令**：`pnpm lint && pnpm test`（改路由或构建结构时加跑 `pnpm build`）。
- **Tailwind v4 坑**：CSS 变量须先在 `@theme inline` 注册或使用 `(--var)` 语法，禁止 `[--var]` 旧写法（`lint`/`tsc` 均不报错但会生成非法 CSS）。
- **数据库写入键**：`games` 表以 `source_id` 为唯一索引（`idx_games_source_id`），同步原地更新并保持 `slug` 稳定，禁止改回用 `slug` 当冲突键。
- **内容同步与收录**：`pnpm build` 只构建页面不跑同步；每日增量由 Coolify Scheduled Task 调 `http://127.0.0.1:3000/api/cron/sync-content`（`Authorization: Bearer`）；作品档案页保持 `noindex, follow`。
- **Cloudflare 防护禁忌**：保持 `fight_mode=false` 与 `ai_bots_protection=disabled`，按 `../krz-ops/runbooks/anti-scrape-baseline.md` 由自定义 WAF 封训练爬虫、放行 AI 搜索引流爬虫。
- 遵守根目录 `../AGENTS.md`：验证通过后直接暂存本次改动 `commit` / `push` 并验 CI。
