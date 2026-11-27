# EcoPick 协作规则

## task.md 记录实际改动

改动记录写在仓库根目录的 `task.md`，按时间顺序追加，最新一条在末尾。

1. 只有产生项目改动才记，包括功能、修复、重构、配置、依赖或规格和文档更新。在本项目中通常涉及 `src/`、`extension/`、`migrations/`、`scripts/`、`tests/`、`wrangler.jsonc`、`package.json` 与 `pnpm-lock.yaml`、`docs/spec.md`、`openapi.json` 和 `docs/acceptance/`。问答、讨论、只读排查、单独运行已有检查（如 `pnpm typecheck`、`pnpm test`）和没有留下改动的尝试都不记。
2. 同一个修改任务只追加一条，合并相关实现、修复和验证。完成后追加，提交或交接前补齐。中断时仅在已有实际改动的情况下标明未完成及剩余事项。
3. 标题格式为 `## YYYY-MM-DD · 分类 · 具体任务名`，日期使用 `America/New_York`（`TZ=America/New_York date +%F`）。分类取功能、修复、重构、配置、依赖、规格或文档。正文通常 2–4 条，简述改动、关键文件及验证结果。验证通常是 `pnpm typecheck`、`pnpm test` 和 `pnpm build`；涉及 Worker 或 D1 时写明是在本地 `wrangler dev`、staging 还是生产上验证的。没有运行相关验证时写明原因。
4. 保留已提交的历史记录，纠错时说明原因。后续提交相关改动时一并包含对应日志。日志规则本身不触发提交、推送或 amend。验收数据和结论仍写在 `docs/acceptance/`，`task.md` 只链接，不复制。
5. 如实区分配置草稿、已验证环境和已发布环境。只改了 `wrangler.jsonc`、迁移或 Secret 名称属于配置草稿；在本地或 staging 跑通属于已验证；执行 `pnpm deploy:staging`、`pnpm deploy:production` 或目录导入成功后才算已发布，并写明是哪个环境。只有用户要求时才记录工时、分支、提交 SHA 或 agent 身份。

## 评分规则

改权重、分档线或证据规则时，在 `src/worker/domain.ts` 发布新的规则版本号，不改已发布的版本，并在 `algorithm_log.md` 追加该版本的公式、依据和算例。

## 界面文案

Avoid unnecessary secondary labels and descriptions. Let the layout do the explaining.

适用于官网 `src/web/` 和扩展面板 `extension/src/panel.ts`。层级、分组和位置已经能说明的内容，不再加副标题、说明句或重复标签。Spec 要求展示的信息不算多余，包括评级名称、可能分数区间、证据状态、缺项、来源和日期、报价时间与价差。
