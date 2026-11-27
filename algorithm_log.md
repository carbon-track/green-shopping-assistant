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
