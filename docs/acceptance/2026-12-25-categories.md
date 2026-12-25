# 55 类商品识别与单项评级验收

2026-12-25 · Chrome 扩展 0.2.0 · 本机构建，未发布

## 范围和运行方式

- `pnpm typecheck`、`pnpm test`（49 项）、`pnpm build --outDir dist/web-categories-020`、`pnpm build:extension:preview` 通过。标准扩展压缩包解压校验通过，13 个文件和构建产物逐字节相同。
- [品类清单](../supported-categories.md)、共享类型、OpenAPI 枚举和[固定样例](../../tests/category-cases.json)核对一致。每类一条正例，均验证选定 ASIN、至少一项结构化参数、保存资格和 Worker 接收。另测主商品与配件、混合品类、多个单位以及冲突和缺项。Worker 路由测试使用 SQLite 执行本地迁移，检查跨品类指标与客户端评分被拒绝。
- 按 [Chromium 环境说明](2026-12-12-extension-air.md#复测)配置 Playwright。隔离 Chrome for Testing 158.0.8127.18，使用 `node tests/extension-check/chromium.mjs --discovery` 回放模拟 Amazon 商品页并拦截外部服务。标准包的 55 款小窗和分类选项均通过。复测另一购物浮层、拖动、详情侧栏和数据导出。
- 依照 [本地审核测试](2026-12-19-cloud.md)执行 `--cloud`，使用本地 Wrangler dev 和独立 D1 路径 `.wrangler/category-check-1225`。取消提交时未写入。确认后显示器进入待审，在本机审核后侧栏查到已验证身份。开启本次会话自动提交，切换至垃圾袋，提交的是 60% 这一数值和商品身份，未携带分数。

## 评分检查

- 商品页显示明确的消费后再生材料占比才试算。0% 可得 E，缺项或标签仅写 recycled 不出分。含包装字样、字段冲突及材料类型不匹配不会生成估分。
- 1.5 gpm 的花洒与浴室龙头各自采用不同基准，单测分别为 A 80 与 B 64。浏览器从花洒切换到缺少流量的新规格时清除旧分。侧栏能展开依据。
- 模拟已审核的美国空气净化器，PM2.5 CADR 为 283 cfm、IEF 为 8.4 cfm/W，侧栏出现 75 分。单测另核对各档边界、过期快照、待审和来源不符。未使用商家烟尘 CADR 代替 PM2.5 数据。

## 限制

模拟页验证了程序路径，未测真实 Amazon 详情字段的覆盖率、变体准确率或在售型号的官方数据库命中率。未联网刷新真实 ENERGY STAR 数据集，未部署至 staging、生产或 Chrome Web Store。旧版线上 Worker 不含新增品类与新字段，实际使用时需要同步升级才可提交新品类和获取净化器评级所需数据。
