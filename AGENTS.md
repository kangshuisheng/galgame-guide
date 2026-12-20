# galgame-guide

- Tailwind v4：CSS 变量须在 `@theme inline` 注册或用 `(--var)`，禁止 `[--var]` 旧写法（lint/tsc 不报错但生成非法 CSS）。
- `games` 表以 `source_id` 为唯一写入键（保持 `slug` 稳定），禁止改回用 `slug` 当冲突键；作品档案页保持 `noindex, follow`。
- 旧版 AI 攻略链路已退役，勿重新引入。
