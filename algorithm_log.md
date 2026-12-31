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

## 2026-12-25 · EcoPick 环保声明核验 1.0.0

规则版本见 [CLAIM_REVIEW_V1](src/worker/domain.ts)，判定见 [claims.ts](extension/src/claims.ts)。核验对象是当前规格的一条具体声明。结论不改变任何评分、权重或分档，缺少来源不扣分。

### 判定依据

- 已核实 = 当前规格一致 ∧ 声明明确且无冲突 ∧ 对象及材料相同 ∧ 来源合格且在有效期内 ∧ 所有适用的百分比精确相等。商品与包装分开核对。材料配比可用于发现矛盾，单凭配比不能证明原料来源。
- 证据不足用于表述宽泛、必要条件缺失、适用范围不清、身份或数值冲突。仅商品页声明用于表述明确但未获得匹配来源的情况，包括暂未查询、查询失败或服务已滤除过期来源。两个状态都不能据此认定宣传失实。
- 只在选中商品与详情 ASIN 一致时提取声明。审核资料要求同 ASIN、同品类、品牌一致，且型号或有效条码至少一项可比，任何可比标识均不能冲突。批准身份本身不能核实一条声明。
- 人工核对的制造商文档或认证记录须有公开 HTTPS 链接。认证类仅接受认证记录。每个商品至多登记 5 条不同种类的来源，按服务器记录的审核时间计算，要求 0 ≤ 资料年龄 < 90 天。重新开启审核时清空。90 天是本版本限制旧资料复用的复核周期，不能推断证书本身的有效期。
- 复印纸仅复用与当前商品匹配、无冲突、非暂定的已核实目录指标，要求来源在同一复核周期内且上下界均等于声明值。ENERGY STAR 复用已有四类美国数据集的唯一匹配，要求审核商品品牌、型号、条码匹配且 Worker 抓取未满 24 小时。侧栏链接显示对应数据集更新日期。

### 算例

1. T 恤声明含 80% 再生聚酯，当前规格的厂商文件已审核且明确为 80%，显示已核实。若文件为 60%，或同页另一处写 60%，则证据不足。
2. 资料仅证明包装无塑料，不能证明整件商品无塑料。若声明针对整件商品且无其他来源，显示仅商品页声明。
3. “Eco-friendly” 未说明具体环境效益，显示证据不足。碳中和还需核算边界、期间及独立核验，生物降解和可堆肥还需标准、条件及时间，本版不核实这些宽泛说法。

## 2026-12-25 · EPA 审核候选匹配 1.0.0

版本为 [CANDIDATES_V1](src/worker/domain.ts)。这是审核员查找资料的规则，与面向用户的声明核验 1.0.0 和各评分规则独立。导入及命中不计分，也不自动认定 ASIN 对应认证商品。

- 共同条件为待审商品 ∧ 品类匹配 ∧ 0 ≤ 快照年龄 < 30 天。按 WaterSense 归档日期与 Safer Choice 下载日期中较早的 UTC 日期计算。30 天是要求定期更新检索资料的本地策略，不表示证书有效期。
- [EPA WaterSense](https://lookforwatersense.epa.gov/products/) 以完整品牌和型号匹配，仅忽略大小写和首尾空格。按[花洒搜索说明](https://lookforwatersense.epa.gov/products/Product-Search-Results-Showerhead.html)避开通配型号，本版保守排除含 X 的字符串、特殊字符及重复键。排除龙头配件、灌溉附加件和无有效指标的行。若来源列出条码且页面提供条码，两者必须相符。可比的最大流量或分区数必须相等。厂牌型号对应多种包装时仍需人工复查。
- [EPA Safer Choice](https://www.epa.gov/enviro/download-additional-envirofacts-datasets) 要求项目、消费品、合作方状态为真、对应细分品类及官方商品链接。原始数字为 12 至 14 位并通过 GTIN 校验后统一至 14 位比较。整表按条码排除跨项目、跨品类、不同企业、商品名或来源链接的歧义，不将不足 12 位的数字猜补为 UPC。
- 例：Moen 84216 浴室龙头与 1.2 gpm 相符时提供检索入口。若同型号页面标称 1.5 gpm 则不提供候选。若一个洗衣剂条码同时指向两种香型，则两种均不推荐。审核员仍须核对原始记录与具体在售包装，单独选择来源并作出审核决定才能发布。

## 2026-12-25 · 商品页 EPA 资料匹配 1.0.0

版本见 [SHOPPING_REFERENCES_V1](src/worker/domain.ts)，复用[候选匹配](src/shared/epa.ts)。只新增待核实资料展示规则，保留声明核验和评分公式。

- 待核实 = 当前所选 ASIN 与详情一致 ∧ 品类及身份可用 ∧ 索引版本匹配且年龄在 [0, 30 天) ∧ 命中 EPA 候选键 ∧ 无已知冲突 ∧ 同项无优先的核验结论。商家是否使用认证字样不影响候选查找。
- WaterSense 核对品类、品牌和完整型号。来源含条码且页面提供条码时要求一致。流量和分区数有值时必须一致，页面对应字段冲突或无法解析也不显示。Safer Choice 核对品类与有效条码。条码或型号命中不能单独证明具体在售版本、配方或包装。
- 例：Moen 84216 标称 1.2 gpm 时显示待核实和目录入口，改成 1.5 gpm 时撤下候选。ECOS 洗衣剂 UPC 749174095367 对应 Safer Choice 来源，尚未审核时仅提示核对香型和包装。有同项已审核证据时走现有验证流程，身份通过本身不升级为已核实。所有结果与评分分开。

## 2026-12-25 · 厂商型号环境资料 1.0.0

版本见 [MANUFACTURER_REPORTS_V1](src/worker/domain.ts)，匹配见 [product-preview.ts](extension/src/product-preview.ts)。厂商资料独立展示，既不修改各类评分规则，也不向商品页声明发放 Verified 标签。

- 美版 AirPods Pro 3 资料显示条件为选中 ASIN 与详情一致 ∧ 耳机类 ∧ 品牌 Apple ∧ 型号 MFHP4LL/A ∧ 标题以 Apple AirPods Pro 3 或 AirPods Pro 3 开头。排除已识别的配件、翻新和套装等。型号依据 [Apple 美国教育产品价目表](https://images.apple.com/education/pricelists/pdfs/Apple_US_Education_Institution_Price_List.pdf#page=13)，仅作型号映射。
- 按 [Apple 2025 年 9 月产品环境报告](https://www.apple.com/environment/pdf/products/airpods/Apple_AirPods_Pro_3_PER_Sept2025.pdf)展示美国上市配置。再生材料质量 ÷ 设备质量 = 40%，不含包装和随附配件。生命周期碳足迹估算 13 kg CO₂e，包括包装和随附配件。沿用 Apple 披露值，不相加或转换成分数。
- 例：标题、型号均符合时展示两项数据及报告日期。改成 AirPods Pro 2、不同料号或仅有标题时不套用该报告。缺失资料不扣分。

## 2026-12-25 · 电子产品单项试算 1.0.0

计算见 [ELECTRONICS_V1](src/worker/domain.ts)，适用条件和逐型号来源见 [electronics.ts](src/shared/electronics.ts)。每项独立计分，不加权汇总。仅限同品类、同用途、同模式及相近测试条件比较。展示分数取 0–100 内的四舍五入整数。沿用单项规则的分档方式，原值保留 10 位小数消除浮点误差后，A ≥ 80、B ≥ 60、C ≥ 40、D ≥ 20、E < 20。799 次对应 79.9 分，显示 80，仍为 B。

| 单项 | 输入与公式 | 算例 |
| --- | --- | --- |
| 电池维护 | 基本使用无需设备电池充电 100，用户可换 75，仅专业人员可换 50，明确不可换 10。EcoPick 按维护依赖程度设定顺序与分值 | 3.5 mm EarPods 有线播放 100 A。POP Mouse 用可换 AA 电池 75 B。仅写用户不能更换不足以推断不可换 |
| 电池循环寿命 | 80% 剩余容量对应的完整循环次数 N 为 1–20,000 的整数。分数 = min(100, 100 × N / 1000) | 500 次为 50 C，800 次为 80 A，1200 次为 100 A。保留原始次数，不代表当前健康度 |
| 待机功耗 | P 为普通待机功率，0–100 W。R = 0.5 W。分数 = 100 × R / (R + P) | 500 mW 为 50 C。每天待机 16 小时约 2.92 kWh/年 |
| 充电器空载功耗 | P 为未接负载时功率，0–10 W。R = 0.1 W。公式同上 | 0.025 W 为 80 A。仅有额定输出 65 W 不计算 |

- 电池维护参考[欧盟电池法规第 11 条](https://eur-lex.europa.eu/eli/reg/2023/1542/oj/eng)对用户和专业人员更换的区分。电池循环参考[手机和平板生态设计要求](https://eur-lex.europa.eu/eli/reg/2023/1670/oj/eng)的 80% 容量条件。EcoPick 选用 1,000 次作为比较点，参考 [Apple](https://support.apple.com/en-us/106348) 和 [Google](https://support.google.com/pixelphone/answer/15738128?hl=en) 部分设备的设计周期。各厂测试条件可能不同。
- 功率参考点取自[显示器](https://eur-lex.europa.eu/eli/reg/2019/2021/oj/eng)、[普通待机](https://eur-lex.europa.eu/eli/reg/2023/826/oj/eng)和[部分外部电源](https://eur-lex.europa.eu/eli/reg/2019/1782/oj/eng)的特定模式要求。设置 R 处为 50 分，功耗越低分数越高。比较点、输入范围及分档为 EcoPick 自定，不作法规适用、达标或认证判断。年用电量 = P × 每日小时数 × 365 / 1000，默认 16 小时，可调 0–24 小时，不影响分数。网络待机、运行功率、输出功率不能替用。
- 所选 ASIN 与详情一致才分析。型号资料要求品牌、标题与相应型号条件相符。已识别的配件、翻新或套装不套用新品资料。系列设计目标单独标注，不能证明在售配置。结构化读数必须有明确条件和单位，排除区间、冲突和超界数据。缺失不扣分。小窗展示首个可用单项，侧栏展开各项。所有结果均不改变已审核目录、声明核验和推荐。
- [Apple 美国料号表](https://www.apple.com/education/pricelists/pdfs/Apple_US_Education_Institution_Price_List.pdf#page=13)与 [EarPods 接口说明](https://support.apple.com/en-us/108042)配合核对。MWU53AM/A 仅对应 3.5 mm，标题切到 USB-C 时撤下该结果。[Sony WH-1000XM5 使用说明](https://helpguide.sony.net/mdr/wh1000xm5/v1/en/contents/TP1000534744.html)支持关机有线播放，试算只覆盖这种用法。蓝牙和降噪仍需供电。[Logitech POP Mouse](https://support.logi.com/hc/en-150/articles/4404835601431-Specification-POP-Mouse) 等型号按电池规格匹配。
- [iPhone 16 / 16 Plus](https://www.apple.com/environment/pdf/products/iphone/iPhone_16_and_iPhone_16_Plus_PER_Sept2024.pdf#page=10) 和 [iPhone 17](https://www.apple.com/environment/pdf/products/iphone/iPhone_17_PER_Sept2025.pdf) 的环境数据另核对[美国型号](https://support.apple.com/en-us/108044)和存储容量。[Galaxy S25](https://pages.samsung.com/us/epeat/PCF_Galaxy_S25.pdf#page=4) 的碳数据限定美国目的地情景。[iFixit AirPods Pro 3](https://www.ifixit.com/News/113507/airpods-pro-3-teardown-still-a-tragedy) 等拆解分保留来源和 10 分量表。碳足迹、材料比例、更新期限和第三方维修分均不转换为 EcoPick 分数。

## 2026-12-28 · 电子产品五维试算 1.0.0

扩展 0.4.0 新增 [DEVICE_PROFILE_V1](src/worker/domain.ts)。[型号匹配](src/shared/electronics.ts)与[五维计算](src/shared/device-profile.ts)仅用于本地购物参考。独立保留电子产品单项试算 1.0.0 和第三方原始分。新增规则允许对明确范围的厂商量化披露和独立维修评分构建比较维度，不变更原目录评级、审核、推荐或认证。权重、比例换算和参照点均由 EcoPick 选定，未经生命周期权重校准，不同产品类别、测试方法和生命周期边界之间不宜比较。

### 输入与可比范围

| 维度 | 权重 | 计分和限制 |
| --- | ---: | --- |
| 碳足迹 | 25% | 有同口径美国上市配置报告时，生命周期排放为 X kg CO₂e，分数为 100 × R / (R + X)。固定参照 R 分别为 iPhone 16 128 GB 的 56 kg 和 AirPods Pro 3 的 13 kg，均含盒装配件与包装，参照点为 50 分，不代表市场平均。其他口径如特定工厂的地区运输情景仅供查看 |
| 维修性 | 25% | 对指定产品的 iFixit 拆解分乘 10。保留原分、来源和暂定状态。有线免充电、可换电池等不能说明整机维修性 |
| 寿命 | 20% | 优先按单项规则取 80% 容量循环寿命分，缺失时可用有来源的安全支持年数 Y，从上市时计，min(100, 100 × Y / 7)。七年参照来自 [Google 的支持承诺](https://support.google.com/pixelphone/answer/4457705?hl=en)。两类指标不叠加，均不能说明当前电池健康或剩余可用年数 |
| 材料 | 15% | 设备整机再生材料质量百分比直接作为 0–100 分。排除单一零部件、包装及未核验营销文案 |
| 能耗 | 15% | 手机采用厂商报告中相对美国 DOE 电池充电器标准的节能百分比，仅反映充电测试。其他适用品类沿用现有普通待机或空载单项分，模式间不作横比 |

- 首先要求当前选择和详情 ASIN 一致。现有单项的结构化商品页参数标为待核实。另按品牌、标题、美国型号和唯一容量匹配 iPhone，不跨型号套用。翻新、配件或容量冲突不获取新品环境数据。电池设计目标可属于同系列。跨维度有相关性，例如充电能耗同时影响生命周期排放，本模型不计算减排量。
- 覆盖率为有可计分依据维度的权重之和。明确的 0 分参与覆盖，缺失、非有限或超界值不参与。覆盖率不衡量在售规格的真实性或证据质量。全部五项齐备才汇总，缺项不补零、不重新分配权重。只披露下限 m 时采用保守闭包 [m,100]，包括“超过 m”的情况。
- 五维分上下界分别为 Σ(权重 × 维度下界) 和 Σ(权重 × 维度上界)，以百分数为权重。总分下界向下、上界向上取整展示。分档使用未取整的上下界与现有单项分界 A ≥ 80、B ≥ 60、C ≥ 40、D ≥ 20、E < 20。跨档显示下限等级和可能范围。该区间只描述披露值的范围，未量化测量、模型或匹配误差。

### 型号依据及算例

- [Apple 美国型号](https://support.apple.com/en-us/108044)与 [iPhone 16 / 16 Plus 环境报告](https://www.apple.com/environment/pdf/products/iphone/iPhone_16_and_iPhone_16_Plus_PER_Sept2024.pdf#page=10)对应 A3081 / A3082。128、256、512 GB 排放分别为 56、61、74 和 60、64、77 kg CO₂e。整机再生材料超过 30%，充电测试至少低 60%。[iPhone 16 Pro / Pro Max 报告](https://www.apple.com/environment/pdf/products/iphone/iPhone_16_Pro_and_iPhone_16_Pro_Max_PER_Sept2024.pdf#page=10)对应 A3083 / A3084。Pro 的 128、256、512 GB、1 TB 分别 66、72、84、95 kg，Pro Max 从 256 GB 起分别 74、86、97 kg。再生材料超过 25%，充电测试至少低 54%。[iFixit 标准版](https://www.ifixit.com/News/100352/we-hot-wired-the-iphone-16)和[全系拆解说明](https://www.ifixit.com/News/100693/more-modular-than-ever-before-iphone-16-pro-and-pro-max-teardown)给出拆解时的 7/10。[原厂电池设计目标](https://support.apple.com/en-us/106348)适用于该系列。
- A3081 128 GB 按表格顺序为 50、70、100、[30,100]、[60,100]。下界为 12.5 + 17.5 + 20 + 4.5 + 9 = 63.5，上界 80，显示 63–80、B 至 A，覆盖 100%。A3082 128 GB 的上界约 79.57，显示上界也为 80，实际等级止于 B。
- [iPhone 17](https://www.apple.com/environment/pdf/products/iphone/iPhone_17_PER_Sept2025.pdf)仅对 A3258 256 GB 采用 55 kg、30% 再生材料及充电测试至少低 55%，加上电池设计寿命共 75%。没有借用 Pro 版维修分。
- [AirPods Pro 3](https://www.apple.com/environment/pdf/products/airpods/Apple_AirPods_Pro_3_PER_Sept2025.pdf)美国型号 MFHP4LL/A 的碳足迹、[维修性](https://www.ifixit.com/News/113507/airpods-pro-3-teardown-still-a-tragedy)、材料三项分别为 50、0、40，覆盖 65%。单有充电器达标说明不生成节能百分比。EarPods 有线播放的 100 分仅属电池维护单项，本规则没有整机维修分，五维覆盖为 0%。两者均无综合分。

## 2026-12-28 · 厂商报告候选与审核 1.0.0

- `REPORT_REFERENCES_V1` 只用于资料展示。所有评分、证据权重及覆盖率保持原样。数据来自 [Boavizta](https://github.com/Boavizta/environmental-footprint-data) 的厂商报告索引和已有 AirPods Pro 3 参考资料。不同配置或市场的碳足迹可能不同，故不把索引结果当作商品已核实的结论。
- 候选键为品类、品牌和完整型号。去首尾空白、压缩连续空白、忽略大小写，仅去掉显示器原始记录尾部的 Monitor 标签。保留容量及型号后缀。同键重复、厂商域名不符、日期缺失、总排放量无效、快照超过 30 天均不引用。使用原表 gwp_total 的 kg CO₂e 数值，不推算缺项。
- 公开条件为身份通过、审核员明确勾选、待审版本和报告内容摘要均匹配。保存审核时的独立快照，沿用 90 天审核有效期，重开时撤下。举例，Google Pixel 7 的候选不能套给 Pixel 7 Pro。Apple MFHP4LL/A 的候选引用已有的厂商报告和 iFixit 来源，保留维修性 0/10 这个有效数值。

## 2026-12-31 · 厂商报告搜索候选 1.0.0

- 新增独立的 `REPORT_DISCOVERY_V1`，保留 `REPORT_REFERENCES_V1` 和全部既有评分规则。搜索返回的数字未经人工核对，故不计入分数、分档或证据覆盖率。品牌和型号仅折叠空白、忽略大小写，保留后缀、容量和标点。
- 入队条件为已告知并提交的待审型号、厂商域名在允许列表、已有报告未命中。候选条件为型号完全一致、报告日期有效且不晚于当日、厂商 HTTPS 地址出现在本次搜索来源、至少一项显式指标有效。生命周期排放范围为 0 < kg CO₂e < 100000，整机再生材料为 0% 到 100%，维修性为 0 到 10。缺项留空，出现非法值整份退回。
- 候选、无匹配和已有索引命中均保留 30 天，失败等待 7 天。模型检索结果按品类、品牌、型号去重。每个 ASIN 仍需单独核实报告与商品，内容摘要和待审版本必须一致。公开快照沿用 90 天有效期。
- 合成算例中，两个同型号商品只搜一次。报告载明再生材料 22%、维修性 0/10，缺少碳排放时只显示前两项。审核其中一个不授权另一个。若报告型号多出 Pro 后缀，整份不入队。
