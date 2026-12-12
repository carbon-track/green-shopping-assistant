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

## 尚待实机确认

内置浏览器打开 [Blueair 商品页](https://www.amazon.com/dp/B0BN2LZ9JH) 时仅显示继续购物入口。未在用户 Chrome 中安装扩展，尚未核对真实 Amazon DOM、Manifest V3 后台唤醒或 Chrome 对本机网络的访问。需要在开发配置中加载预览包，检查当前变体的 ASIN、品牌、型号和条码是否可读，再切换规格并核对面板、原始指标和网络请求。对缺少关键字段的页面，不应仅凭标题或旧样本给出结果。
