# 商品名称、缩略图与 AirPods Pro 3 资料验收

2026-12-25 · 扩展 0.3.2 · 本地构建

- `pnpm typecheck`、`pnpm test`（62 项）、`pnpm build --outDir dist/web-products-032`、`pnpm build:extension` 和 `pnpm build:extension:preview` 通过。标准 ZIP 14 个文件与构建结果逐字节一致，未增加权限。保留 0.3.1 的 EPA 索引及原有有效期。
- Chrome for Testing 158 的 `node tests/extension-check/chromium.mjs --discovery` 通过。复用用户截图中的标题和型号，模拟 ASIN 与 Amazon 详情页，拦截图片请求提供测试用耳机示意图。小窗和详情侧栏显示 Apple AirPods Pro 3、MFHP4LL/A 和[厂商型号资料](../../algorithm_log.md)，未虚构评分。另测简写、配件、翻新、其他型号和图片地址限制。
- 将图片替换为非 Amazon 网址后不再显示，恢复主图后重新出现。切换至不同 ASIN 的 AirPods Pro 2 时，旧图和报告清除。未将标题、图片网址加入本地保存或云端商品提交。回归 85 类小窗、拖动、另一购物浮层、证据、保存和导出。
- 未在用户的真实 Amazon 页面和 Honey 环境复测。主图取决于页面结构、图片是否已加载和 CDN 可用性，浏览器可能从 Amazon 图片服务器重新加载主图。Apple 报告对应型号，未审核示例 Amazon ASIN。未发布。
