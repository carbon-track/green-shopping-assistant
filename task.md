# 改动记录

记录规则见 [AGENTS.md](AGENTS.md)。

## 2026-11-26 · 文档 · 添加 agent 协作规则

- 新增 `AGENTS.md`，写入 `task.md` 改动记录规则和界面文案规则，并按本项目的目录、验证命令和 staging/生产环境做了调整。
- 新增 `CLAUDE.md`，通过 `@AGENTS.md` 引用同一份规则，避免两处内容不一致。
- 新增本文件并记下第一条。
- 未运行 typecheck、test 或 build：本次只改了文档，没有改代码。

## 2026-11-26 · 功能 · 定下正式评分规则 1.0.0 并整理首批真实商品目录

- 按 EPA CPG、Green Seal GS-7 和 Paper Calculator 等文献定下规则 1.0.0：纤维 90%、包装 10%，A/B/C/D 最低分 90/45/27/11。代码在 `src/worker/domain.ts` 的 `PAPER_PROFILE_V1`，公式、依据和算例见 [algorithm_log.md](algorithm_log.md)，并同步了 `docs/spec.md`、`README.md` 和 `AGENTS.md`。
- 新增 `scripts/real-catalog.ts` 和 `scripts/export-real-catalog.ts`，把 [首批验收](docs/acceptance/2026-11-26.md) 中出分的 8 条商品整理成导入批次；默认输出 staging 草稿（规则 0.1.0），`--approved` 输出规则 1.0.0 的生产批次。
- `pnpm typecheck`、`pnpm test`（19 项）和 `pnpm build` 通过；新测试用内存 D1 验证生产导入后 8 条商品的等级和分数。
- 只是配置草稿：批次尚未导入 staging 或生产，正式站目录仍为空。

## 2026-11-28 · 功能 · 真实商品目录导入命令

- 新增 `scripts/import-real-catalog.ts`：自动读取目标环境当前批次号，导入真实商品批次后逐条查询并确认都已出分；只接受本地、`ecopick-staging` 和正式域名，正式域名只接受 `--approved`，支持 `--exclude` 和 `--dry-run`。`scripts/real-catalog.ts` 增加排除 ASIN 的选项，README 补充用法。
- 在本地 `wrangler dev`（`APP_ENV=production`，独立 D1）验证：规则 1.0.0 的 8 条商品导入成功，等级与 [algorithm_log.md](algorithm_log.md) 一致，重复导入返回 unchanged，草稿批次被拒绝；浏览器中示例和粘贴链接都显示评级、证据和规则名。
- `pnpm typecheck`、`pnpm test`（19 项）通过。
- 尚未导入 staging 或正式站：需要对应环境的管理员密钥。

## 2026-11-28 · 功能 · 官网图标、评分说明和示例链接

- 新增 `public/favicon.svg`，用页眉同款绿叶作为浏览器标签图标，`index.html` 引用。
- 新增 `src/web/Method.tsx`，把 How we rate 扩展为公式、两项指标的计分方式、A–E 分档表（含各档对应的 PCR 和 EPA/Green Seal 30% 线）、包装未知时的分数区间算例、证据 90 天有效期和不覆盖的范围。内容由当前规则的权重和分档线计算；目录为空时按正式规则 1.0.0 展示，不再空白。
- `GET /api/v1/examples` 的 `methodology` 增加 `version` 和 `thresholds`，同步 `src/shared/contracts.ts`、`openapi.json` 和 `tests/worker.test.ts`。输入框下的示例改为显示商品名和 `amazon.com/dp/ASIN` 的卡片，点击即填入链接并查询。
- `pnpm typecheck`、`pnpm test`（19 项）和 `pnpm build` 通过。本地 `wrangler dev`（`APP_ENV=production`，独立 D1，导入规则 1.0.0 批次）在 1440px 和 375px 宽度下检查：示例 Boise ASPEN 100 返回 A 90–100，无横向滚动。正式站目录仍为空，所以线上暂时不会显示示例卡片。

## 2026-11-28 · 功能 · 评分说明区改为整宽排版

- `src/web/Method.tsx` 和 `src/web/style.css`：How we rate 区从左窄右长的两栏改为三行，左下角不再留空。第一行左侧是标题和简介，右侧是公式和规则版本；第二行左侧是两项权重，右侧是 A–E 分档表（去掉重复的 Grades 小标题，表格保留屏幕阅读器标题）；第三行是分数区间、证据和不覆盖范围三栏。900px 以下前两行改为单栏，690px 以下全部单栏。
- `pnpm typecheck`、`pnpm test`（19 项）和 `pnpm build` 通过。在本地 `wrangler dev`（`APP_ENV=production`，已导入规则 1.0.0 批次）下检查了 1440px、800px 和 375px 宽度：公式框与分档表左对齐，没有横向滚动。

## 2026-11-28 · 配置 · 环境变量示例文件

- 新增 `.env.example`，列出脚本用的 `ECOPICK_LOCAL_ADMIN_API_KEY`、`ECOPICK_STAGING_ADMIN_API_KEY`、`ECOPICK_PRODUCTION_ADMIN_API_KEY`，以及注释掉的 `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`；`.gitignore` 放行该文件，`.env` 仍被忽略。`.dev.vars.example` 补充可覆盖的 `APP_ENV`、`ENABLE_EXTENSION_LOOKUP`、`ENABLE_OFFICIAL_OFFERS` 和 `ENABLE_RECOMMENDATIONS`。
- 新增 `scripts/load-env.ts`，由 `import-real-catalog.ts`、`seed-demo.ts` 和 `audit-real-catalog.ts` 引入，自动读取 `.env`：shell 中已有的值优先，空值跳过。README 补充两份文件的用途和正式站密钥的设置方式。
- `pnpm typecheck` 和 `pnpm test`（19 项）通过；用临时 `.env` 验证了读取、空值跳过和 shell 优先，测试后已删除。未运行 `pnpm build`：没有改网站或扩展代码。
