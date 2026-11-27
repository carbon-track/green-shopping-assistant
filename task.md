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
