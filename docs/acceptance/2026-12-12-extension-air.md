# 空气净化器扩展预览与本地回放

2026-12-12 使用本地 Wrangler dev、独立审核 D1 和[同步的 ENERGY STAR 数据](2026-12-12-energy-star.md)。按 [README](../../README.md#preview-automatic-matching-in-chrome) 构建。未修改生产开关或公开目录。

## 本机浏览器回放

[回放页](http://127.0.0.1:8792/extension-check/)使用虚构 ASIN 和模拟规格表，型号、条码取自官方快照。页面加载扩展的内容脚本、后台匹配和面板代码，以本地消息传递替代 Chrome 扩展运行环境。当前商品不需要预先写入 ASIN 对照表。

| 操作 | 观察结果 |
| --- | --- |
| 初次进入，打开 Blueair 面板 | 自动提示 193 kWh/年。键盘展开后显示 3332111100、439 ft²、IEF 8.4、烟尘 CADR 283 cfm、官方 ID 4079328、来源日期和待核验状态，无等级 |
| Hold details 后选择 LEVOIT | 所选 ASIN 与详情 ASIN 不同，旧数值消失 |
| Load details | 切换为 LEVOIT Core 400S，237 kWh/年 |
| Hide UPC，再 Restore UPC | 同一 ASIN 的数值先消失再恢复 |
| Two-pack 或 Shared UPC | 双件装及跨型号共用条码均不显示数值 |
| 切回 Blueair | 恢复 193 kWh/年 |

## 隔离与自动化

扩展后台只对固定本机地址发起无请求体的 GET。空气净化器身份信息只在内容脚本与扩展后台间传递。审核服务仅返回官方快照，不开放审核写入或跨站读取权限。测试覆盖请求地址、凭据、快照时效、冲突和服务不可用。核对正式构建的清单与源文件相同，产物未包含预览地址和空气净化器消息。两种扩展均未打包回放用的模拟运行环境。

## 首次回放的未决项

内置浏览器打开 [Blueair 商品页](https://www.amazon.com/dp/B0BN2LZ9JH) 时仅显示继续购物入口。未在用户 Chrome 中安装扩展，尚未核对真实 Amazon DOM、Manifest V3 后台唤醒或 Chrome 对本机网络的访问。需要在开发配置中加载预览包，检查当前变体的 ASIN、品牌、型号和条码是否可读，再切换规格并核对面板、原始指标和网络请求。对缺少关键字段的页面，不应仅凭标题或旧样本给出结果。

## 追加实测 · 2026-12-12

### 隔离 Chromium 中加载预览扩展

用 Playwright 和 Chrome for Testing 158.0.8127.18 的独立临时配置加载 `dist/extension-preview`。在本地拦截测试页请求并提供模拟商品 DOM，去掉回放脚本。实际 Manifest V3 内容脚本、后台进程、扩展消息及封闭 Shadow DOM 按钮参与运行。通过浏览器的无障碍树检查按钮文本。本机 Wrangler dev 与 D1 提供纸品和能效数据。

- Blueair 提示 193 kWh/年，选中 LEVOIT 但旧详情未更新时不再显示旧数值，新详情到达后提示 237 kWh/年。
- 双件装、缺 UPC、共用条码均显示待检查，恢复 LEVOIT 后重新显示 237 kWh/年。
- Boise 纸品提示 C 级和两个更高评级候选。本地扩展用例的 6 次快照读取和 1 次纸品分析均返回 200，无外部商品请求。

### 真实网站的限制

内置浏览器访问 B08R794ZMX 时出现 Amazon 继续购物验证页，未点击。隔离 Chromium 的公开页面检查单独请求 B0BN2LZ9JH 一次，返回文档没有商品标题，脚本停止。只允许固定商品 HTML 读取，拒绝重定向，不执行站点脚本，不提交表单。没有登录、操作购物车、结算或更改账户。未完成真实商品 DOM、动态变体加载和线上字段覆盖率验收。不能据此判断商品是否下架。

### 官方快照一致性

以当日 253 条美国市场记录为输入，其中 161 条有有效条码。将记录的品牌、型号及每个规范条码分别构造成单件商品输入，共 393 组。295 组返回正确的候选编号，覆盖 118 个官方记录 ID，86 组因冲突被拦下，12 组仅部分匹配。每组分别更改品牌、型号或选择其他 ASIN，1,179 次负向检查均未显示候选。输入与匹配库取自同一快照，只验证逻辑一致性，不能估计 Amazon 实际命中率。

### 复测

先按 README 启动 8791 和 8792，核对纸品目录有效、官方快照已更新，执行 `pnpm build:extension:preview`。一致性检查只需本地审核服务。隔离浏览器测试另需可由 Node 解析的 Playwright 和已安装的 Chromium，允许通过 `NODE_PATH` 指定现有模块目录，通过 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 指定 Chrome for Testing 可执行文件。未将 Playwright 加入项目依赖。

```sh
node --import tsx tests/extension-check/coverage.ts
node tests/extension-check/chromium.mjs
```

上述命令只用本地数据。第二条可选加 `--live`，只读检查最多三个固定商品文档，遇到验证页、重定向或缺少商品标题即停止。查看输出中的 Live 行，进程正常退出仅表示本地断言通过。浏览器使用新建的临时配置目录，关闭时不递归删除目录。未保存真实站点页面、截图或验证链接到仓库。
