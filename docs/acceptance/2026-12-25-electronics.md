# 电子产品单项分析验收

2026-12-25 · Chrome 扩展 0.3.5 · 电子产品规则 1.0.0

## 本地检查

- `pnpm typecheck`、`pnpm test`（73 项）、`pnpm build --outDir dist/web-devices-035-check`、`pnpm build:extension:preview` 通过。正式配置 ZIP 共 14 个文件，校验 CRC、文件清单及逐文件字节一致性。
- [单项测试](../../tests/electronics.test.ts)逐类覆盖 20 种电子产品的明确输入和无资料场景，另测配件、翻新、跨型号与跨容量、外部评分、冲突读数、非标准单位及临界分档。
- 在隔离 Chromium 158.0.8127.18 中运行 `node tests/extension-check/chromium.mjs --discovery`。使用本地模拟商品页和测试响应，回放 [92 类样例](../../tests/category-cases.json)。小窗、详情、Pico 表情、保存品类、导出、变体延迟、其他购物挂件共存和隐私检查均通过。

| 回放场景 | 观察结果 |
| --- | --- |
| 按用户截图还原 B0D9ML2N4G、Apple、MWU53AM/A 和 3.5 mm 标题 | 电池维护单项 100 A，标注型号匹配待核实，显示 Apple 链接，小窗详情和保存按钮完整可见 |
| 先换 USB-C 标题，后换 MYQY3AM/A 型号 | 冲突时移除旧分数及型号说明，匹配后恢复 USB-C 说明 |
| AirPods Pro 3 MFHP4LL/A | 厂商报告与 iFixit 原分分别显示。切换型号撤下旧报告。仅查看小窗未增加服务请求，测试商品标题及图片未进入本地保存 |
| Pixel 9 Pro、iPhone 17 A3258 | 前者展示系列设计周期和更新期限。后者从 256 GB 改为 512 GB 后撤下 256 GB 环境数据，保留适用的系列信息 |
| 电视 500 mW 待机 | 16 小时/日显示 2.92 kWh/年，键盘调至 24 小时显示 4.38 kWh/年。改为范围值后撤下试算和滑块 |

## 边界

以上仅验证本地逻辑和交互，未访问真实 Amazon 商品，未估算线上命中率。20 类代表有条件可分析，页面可能缺少明确读数，型号资料也只覆盖部分商品。单项分、厂商披露与第三方维修分不能作为整机环保结论。见[评分记录](../../algorithm_log.md)和[适用类别](../supported-categories.md)。

本轮未取得可用于新增本地索引的 ENERGY STAR 全量快照，部分品类提供目录入口，保留原有审核流程。未改 D1，未运行 wrangler dev、staging 或生产验证。新增品类的云端提交需同步部署 Worker。未发布扩展。
