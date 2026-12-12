# ENERGY STAR 空气净化器同步与比较

2026-12-12 在本机 Wrangler dev、独立审核 D1 和[后台空气净化器页](http://127.0.0.1:8792/#air)验证。按 [README](../../README.md#compare-energy-star-air-cleaners-locally) 启动。

## 来源与范围

通过 [ENERGY STAR 空气净化器 v3.0](https://data.energystar.gov/Active-Specifications/ENERGY-STAR-Certified-Room-Air-Cleaners-V3-0/gaa3-swy6) 的[字段说明](https://data.energystar.gov/api/views/gaa3-swy6)和[全表响应](https://data.energystar.gov/resource/gaa3-swy6.json?$limit=50000)核对。数据更新时间为 2026-12-12 14:15:19 UTC。首次本地同步与手动刷新后的原始响应 SHA-256 均为 `44d491da4aa3295f03d13cc1ff8f803b9d45bf1868b5ea75f8b500146a2507b4`，与直接下载结果一致。

按官方 ID 保留 256 条独立记录，253 条市场包括美国。其中 161 条有通过标准长度及校验位检查的条码，92 条没有，16 条型号含星号。35 条至少有一个有效 GTIN 在全表对应多个品牌型号组合。各风险标签可以重叠。保留原 UPC 字段，未猜测补齐非标准长度条码。

## 浏览器验证

- 搜索 `074000709430` 同时出现 Midea KJ500G-L1（4690234）和 Sharp AirMac X7（4690254）。两条均显示条码冲突，选中后手动刷新仍分别展示。
- 将面积设为 250 ft²，返回下表两条。两者烟尘 CADR 均为 161 cfm，界面显示 Blueair 每年少用 35 kWh。官方年耗电按每天运行 16 小时估计，实际使用量因工况而异。

| 品牌与型号 | 官方 ID | 综合能效 IEF（cfm/W） | 年耗电（kWh） | PM2.5 CADR（cfm） |
| --- | --- | ---: | ---: | ---: |
| Blueair 4512311000 | [4611094](https://data.energystar.gov/resource/gaa3-swy6.json?pd_id=4611094) | 8.6 | 110 | 162 |
| LEVOIT LAP-C341S-WUSZ | [4614674](https://data.energystar.gov/resource/gaa3-swy6.json?pd_id=4614674) | 6.5 | 145 | 161 |

## 回归与边界

[自动化测试](../../tests/review.test.ts) 使用模拟响应和内存 SQLite 验证跨市场冲突、重复 ID、缺失有效条码、指标异常、记录数不匹配、上游 503、旧快照回写和纸品审核隔离。快照只保留最近一次成功结果。打开页面按缓存时间触发刷新，未部署定时任务。未核验 ASIN、发放评级或导入公开目录。
