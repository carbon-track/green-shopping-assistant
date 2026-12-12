# Amazon 美国站空气净化器候选匹配

2026-12-12 在本地官网 8791 与审核后台 8792 使用两个独立 Wrangler dev 和 D1 数据库复查。启动方法见 [README](../../README.md#match-amazon-air-cleaners-in-the-local-preview)。未部署或发布数据。

## 三条待核验线索

使用[当日官方快照](2026-12-12-energy-star.md)。表中销售线索来自历史检索记录，未实测当前 Amazon.com 选中变体。第二、三行是第三方索引。销售线索只提供身份字段，能耗等指标全部来自 ENERGY STAR。样本按可取得资料选取，不能外推出平台覆盖率。

| ASIN | 线索来源 | 品牌与型号 | UPC | 对应 ENERGY STAR 候选 | 年用电量（kWh） |
| --- | --- | --- | --- | --- | ---: |
| B0BN2LZ9JH | [Amazon 商品详情快照](https://www.amazon.com/dp/B0BN2LZ9JH) | Blueair 3332111100 | 689122023021 | [4079328](https://data.energystar.gov/resource/gaa3-swy6.json?pd_id=4079328) | 193 |
| B08KPJCDN6 | [Device.report](https://device.report/blueair/3131000000) | Blueair 3131000000 | 689122023182 | [4510391](https://data.energystar.gov/resource/gaa3-swy6.json?pd_id=4510391) | 89 |
| B08R794ZMX | [Device.report](https://device.report/levoit/core-400s) | LEVOIT Core 400S | 810043373685 | [4027325](https://data.energystar.gov/resource/gaa3-swy6.json?pd_id=4027325) | 237 |

## 复查结果

- 在官网分别粘贴完整链接、无协议链接和裸 ASIN，三次均返回上表候选编号。第一条显示 439 ft²、IEF 8.4、193 kWh/年及待核验状态。随后输入 `B000000001`，旧指标消失。输入 `B00154Z0L4` 恢复 Boise 评级 C。
- 在[后台](http://127.0.0.1:8792/#air/B0BN2LZ9JH)为第一条粘贴第三条的详情，页面提示 ASIN 不符，保存禁用。改用第一条对应字段后，识别出 4079328。未将样本标为已审核。
- [自动化测试](../../tests/review.test.ts) 使用内存 SQLite 检查保存、版本冲突、跨来源读取限制、字段冲突、多件装、通配符及更新后重新匹配。常规生产构建未包含后台地址和候选接口，默认网站响应头保持不变。

## 范围

匹配不去除型号标点或后缀。品牌、完整型号、有效条码共同唯一指向同一美国记录才显示候选。跨市场条码冲突、多个候选或通配型号需进一步核实。快照超过 24 小时后官网本地预览隐藏候选，打开后台重新同步即可。页面输入仍需检查是否为单机、是否包含配件或不同规格。未提供实时抓取、自动确认、评级或扩展端匹配。
