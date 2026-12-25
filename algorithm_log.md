# EcoPick 评分算法记录

记录评分规则每个版本的公式、参数、依据和算例。代码里的规则在 `src/worker/domain.ts`：正式规则是 `PAPER_PROFILE_V1`，试算规则是 `PROVISIONAL_PAPER_PROFILE`。已发布的目录批次会保存当时的规则，所以改规则必须发新版本号，不能原地修改旧版本。

## 2026-11-26 · 规则 1.0.0（正式）

项目负责人在 2026-11-26 要求按公开文献定下正式规则，本版本据此确定。Spec 发布第 1 步要求研究组批准；以后研究组复核如有调整，结论以新版本号记录在这里。

### 公式

每款商品只看两项能在商品层面核实的指标：

- **消费后再生纤维（PCR）**：核实的百分比，0–100。这一项没核实就不出分。
- **销售包装**：内层令包和外箱都核实无塑记 100，确认含塑记 0，未核实取 0–100。覆膜纸令包也算含塑。

分数 = 0.9 × PCR + 0.1 × 包装。包装未知时分数是一个区间，**按区间下限定级**，上限只用于展示可能达到的等级。

| 等级 | 最低分 | 按 PCR 理解（包装未知或含塑） |
| --- | --- | --- |
| A | 90 | 100% PCR |
| B | 45 | 50%–99% PCR |
| C | 27 | 30%–49% PCR，达到美国联邦采购最低线 |
| D | 11 | 约 12%–29% PCR |
| E | 11 以下 | 原生纤维纸，或 PCR 很低 |

包装核实无塑时加 10 分，最多把商品提升一档，比如 40% PCR 无塑记 46 分，为 B。

### 依据

1. **纤维占 90%。** 再生纤维决定了复印纸的主要环境差异。按 Environmental Defense 的 Paper Calculator 测算，100% 再生复印纸比 100% 原生纸少用 100% 的木材，净温室气体排放少约 38%，总能耗少约 44%（[EPN 2007 报告](https://environmentalpaper.org/wp-content/uploads/2017/09/state-of-the-paper-industry-2007-executive.pdf)，数据较早）。用同一工具的其他测算结果相近：温室气体少 37%，能耗少 33%（[StopWaste](https://guides.stopwaste.org/paper-products/node/75)）。EPN 较新的资料给出再生浆平均节能 31%（[EPN 再生纤维说明](https://environmentalpaper.org/wp-content/uploads/2018/05/EPN-recycled-fiber-fact-sheet.pdf)）。
2. **包装占 10%。** 令包的质量很小，按 50 lb 包装纸加 7 lb 聚乙烯涂层的常见规格（[COCC 令包说明](https://wtest.cocc.edu/committees/sustainability/files/reamwrap.pdf)）估算，一张令包约 20 g，不到一令 Letter 纸（约 2.3 kg）的 1%。但塑料膜令包在办公纸回收流里不被接受，覆膜纸令包的塑料层在回收时要剔除填埋，也有地方不收（[同上](https://wtest.cocc.edu/committees/sustainability/files/reamwrap.pdf)，[Franklin County](https://franklincountywastedistrict.org/q/109/Copy-Paper-Wrapper)）。美国塑料整体回收率只有 8.7%（2018 年，[EPA](https://www.epa.gov/facts-and-figures-about-materials-waste-and-recycling/plastics-material-specific-data)）。所以包装给一个不为零、但远小于纤维的权重。试算规则 0.1.0 给了 20%，会让包装分抵得上 25 个百分点的 PCR，也会让无塑包装的原生纸和 30% PCR 的纸同为 D，因此下调。
3. **C 档的分数线对应 30% PCR。** EPA 的综合采购指南（CPG）建议复印纸至少含 30% 消费后纤维（[EPA CPG](https://19january2025snapshot.epa.gov/smm/comprehensive-procurement-guidelines-paper-and-paper-products)）。Green Seal GS-7 第 6.1 版也要求非涂布印刷书写纸（含复印纸）至少 30% 消费后纤维（[GS-7 Ed. 6.1](https://greenseal.org/wp-content/uploads/GS-7-Standard-Ed-6.1-10.2024.pdf)）。0.9 × 30 = 27，所以 C 的最低分是 27。
4. **A 档的分数线对应 100% PCR，B 档对应 50% PCR。** 100% PCR 是复印纸可以达到的最高水平，0.9 × 100 = 90。50% 是 30% 与 100% 之间的整数档，市场上也有对应产品，如 Boise ASPEN 50；0.9 × 50 = 45。
5. **D 档的分数线是 11。** 原生纤维纸只靠包装最多拿 10 分，把 D 的最低分定在 11，保证原生纸无论包装如何都是 E。

### 首批真实商品的结果

证据为 2026-11-26 的人工核验，90 天后（2027-02-24）过期，过期后这些商品不再出分。

| 商品 | PCR | 包装 | 规则 1.0.0 | 试算 0.1.0 |
| --- | --- | --- | --- | --- |
| Boise X-9 `B000J05ETS` | 0% | 未知 | E，0–10 | E，0–20 |
| Boise ASPEN 30 `B00154Z0L4`、`B009R5JB0E` | 30% | 未知 | C，27–37 | D，24–44 |
| Hammermill Great White 30 `B079DH1YGT`、`B008HTG4AQ` | 30% | 未知 | C，27–37 | D，24–44 |
| Hammermill Great White 30 `B00U0377LW` | 30% | 含塑 | C，27 | D，24 |
| Boise ASPEN 100 `B000GLU6AW` | 100% | 未知 | A，90–100 | A，80–100 |
| Hammermill Great White 100 `B009ZMP31K` | 100% | 未知 | A，90–100 | A，80–100 |

`tests/domain.test.ts` 固定了上面分级表里的各档边界，`tests/worker.test.ts` 用这 8 条商品验证生产导入后的等级和分数。

### 局限

- 只评纤维来源和销售包装，不代表碳足迹或碳减排量，也不评漂白方式、森林认证、工厂能源和运输。
- 温室气体和能耗数字来自 2007 年前后的 Paper Calculator 测算，只用来说明纤维的影响远大于包装，没有直接换算成权重。
- 令包质量是按常见规格估算的，不是实测值。
- 联邦采购的 30% 要求出自较早的行政令，现行状态没有核实；Green Seal 的 30% 要求是 2024 年的现行版本。

## 2026-11-26 · 规则 0.1.0（试算）

Spec 初稿的试算参数：纤维 80%，包装 20%；A、B、C、D 最低分为 80、60、40、20。只用于内部验收和 staging，`docs/acceptance/` 里的预期等级按这一版计算。已被 1.0.0 取代，原因见上文依据第 2 条。

## 2026-12-25 · LED 光效试算 0.1.0

- 适用范围为 Amazon 美国站选定规格的 LED 灯泡。只在详情 ASIN 一致、光通量与实际输入功率均明确且为正数时，在扩展本机试算。缺项、冲突、仅有替代白炽灯功率或无法确认规格时不出分。商品页未核实，假定两个数值均为同一灯泡的标称值。混用整包与单灯数值、不同工作模式、方向性等会影响结果。该分数只描述光效，不进入正式环保评级、选品推荐、审核记录或云端提交。
- 参考[欧盟光源能效标签法规 2019/2015 附件 II 表 1–2（2023-09-30 合并版）](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02019R2015-20230930)中的光效参考点。EcoPick 使用原始 lm/W，不对光源类型应用修正系数，不推断适用的法规档位，也不表示获得认证。
- 光效 = lm ÷ W。百分制取四舍五入的 min(100, 100 × 光效 ÷ 210)。以表中最高档起点 210 lm/W 为满分参考。为沿用五档显示，取表内连续的 85、110、135、160 为切点，把 160 及以上归在同一档。用未舍入光效判定 A ≥ 160、B ≥ 135、C ≥ 110、D ≥ 85、E < 85。五档与百分制均为 EcoPick 的试算设计。
- 800 lm ÷ 9 W ≈ 88.9 lm/W，42/100，D。1440 lm ÷ 9 W = 160 lm/W，76/100，A。仅写「60 W equivalent」且没有实际功率时不给分。复印纸 1.0.0 规则不变。

## 2026-12-25 · EcoPick 单项环境指标 1.0.0

`src/worker/domain.ts` 的 `INDICATORS_V1` 为三个独立指标版本化。每个指标只评价一项，权重 100%。同品类、相近用途和同规则内才可比较，不合成生命周期总分。复印纸 1.0.0 和 LED 光效 0.1.0 不变。

各项先把原始分限制在 0–100，消除浮点运算误差（保留十位小数）再分档，显示分四舍五入。A ≥ 80，B ≥ 60，C ≥ 40，D ≥ 20，E < 20。采用五等宽区间便于解释，满分参照和分档都是 EcoPick 的设计，不能推断任何机构的评级、认证或减碳量。缺数、冲突或商品身份不确定时不评分。商品页试算不写入本机商品记录、提交或推荐。

### 消费后再生材料占比

- 适用于卫生纸、厨房纸、面巾纸、纸餐巾和垃圾袋。只读所选商品本体明确的消费后材料百分比，区分纸纤维与塑料，排除包装、一般再生含量、可回收比例及模糊区间。参考 [FTC 再生含量声明说明](https://www.ftc.gov/business-guidance/resources/environmental-claims-summary-green-guides)区分产品、包装及材料来源。FTC 未制定此分数。
- 分值直接取页面声明的百分比。80% 为 80 分 A，40% 为 40 分 C，明确 0% 才是 0 分 E。仅写 100% recycled 没有消费后占比时不出分。来源未核实，未评价强度、用量或制造过程。

### 标称流量降幅

- 单头花洒和普通家用浴室面盆龙头分别参考 [EPA 花洒说明](https://www.epa.gov/watersense/showerheads)的 2.5 gpm 和 [EPA 面盆龙头技术资料](https://www.epa.gov/system/files/documents/2023-08/ws-homes-TRM-3-BathroomSinkFaucetsTechSheet.pdf)的 2.2 gpm。保守地仅对 0.5–5 gpm 的单一商品页标称流量试算，这一输入范围是异常值防护。
- 原始分 = 200 × (1 − 标称流量 ÷ 本类参照流量)。每降低 10 个百分点提高一档，降幅 50% 封顶，等于或高于参照值为 0 分。花洒 2.0 gpm 为 40 分 C，1.5 gpm 为 80 分 A。龙头 1.5 gpm 约 63.64 分，显示 64 分 B。
- 假设供水压力可比。未核实实测压力、喷洒性能或使用时长，不能推断 WaterSense 认证、实际节水量或用户体验。

### 空气净化器运行能效

- 仅在标准版详情侧栏按 ASIN 命中审核通过的身份时计算。要求 Worker 最近 24 小时内获取的完整美国 ENERGY STAR v3.0 数据中品牌、型号及唯一有效条码匹配。使用同一官方记录的 PM2.5 CADR 和 IEF，拒绝用商品页功率、烟尘 CADR 或待审核记录代替。数据缺失、过期、来源不符或低于参考门槛时不显示等级。
- 依据 [ENERGY STAR 空气净化器能效条件](https://www.energystar.gov/products/air_purifiers_cleaners/key_product_criteria)和 [3.0 分析文件](https://www.energystar.gov/sites/default/files/2025-01/ENERGY%20STAR%20Version%203.0%20Room%20Air%20Cleaners%20Data%20and%20Analysis.pdf)，PM2.5 CADR（cfm）在 [30,100)、[100,150)、[150,600] 时，参考 IEF 分别为 4.4、5.4、5.6 cfm/W。
- 原始分 = 50 × 官方 IEF ÷ 参考 IEF。把达到门槛放在量表中点，预留高效型号差异，达到两倍门槛封顶。PM2.5 CADR 为 280 cfm、IEF 为 8.4 时得到 75 分 B。只描述运行能效，不涵盖滤芯、寿命或制造影响。
