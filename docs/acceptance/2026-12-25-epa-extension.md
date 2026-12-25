# 商品页自动匹配 EPA 资料

2026-12-25 · Chrome 扩展 0.3.1 · 未发布

- 将[本地 EPA 快照](2026-12-25-epa.md)重新导入本机 D1 并加 `--extension` 生成精简索引。没有加入 ASIN、审核记录或任意外部网址。未变更扩展权限。2026-12-25 UTC 快照自 2027-01-24 UTC 起不再用于新匹配。更新需重新打包安装。
- 通过 `pnpm typecheck`、`pnpm test`（60 项）、`pnpm build --outDir dist/web-auto-031`、`pnpm build:extension` 和 `pnpm build:extension:preview`。逐一检查 17,220 个候选键在快照日期能解析至 EPA 域名。未逐一联网检查目标页面。标准版压缩包共 14 个文件，均与构建产物逐字节相同。
- Chrome for Testing 158 使用 `node tests/extension-check/chromium.mjs --discovery`。标准包、真实索引、模拟 Amazon 商品页及拦截的云端响应。无 WaterSense 文案的龙头命中 1.2 gpm 候选，改到 1.5 gpm 后移除，原有流量试算仍在。已审核来源出现后取代待核实，模拟的审核回包不代表真实 ASIN 已审核。
- 洗衣剂 UPC 命中 Safer Choice 时显示待核实和 EPA 链接，无重复的仅商家声明、无分数。切换规格清空候选。未打开侧栏时无新增服务请求，未存储商品。复测 85 类小窗、详情、另一购物浮层、保存和导出。
- 未在真实 Amazon 商品上评估覆盖率，未向线上导入或发布。公开分发前仍需按规格复核来源使用范围。
