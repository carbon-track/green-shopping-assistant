# EcoPick 美国商品数据源与匹配调研

2026-12-12 · 内部研究，未导入目录或发布评分

## 建议先做什么

1. **把复印纸的商品身份核验补齐。** 先用现有 8 条可评分 ASIN 做逐条复核。官网和扩展都依赖 ASIN，两个入口需要同一份有出处的「ASIN → 销售规格 → 标准商品」映射。先核对 2 条有条码交叉证据的记录，同时留出待核验和拒绝的测试样本。
2. **用空气净化器做第二品类的离线比较实验。** ENERGY STAR 提供可比较的效率、适用面积与用电量。先展示原始指标和测试条件，等规则独立评审后再引入等级。
3. **用洗衣剂测试认证查询。** EPA Safer Choice 能支持具体认证和无香认证的核验。仅凭入选名单无法给同类产品排出 A–E。先评估商品匹配覆盖率和认证解释的价值。
4. **先不买条码 API。** 本次两个公开数据接口均可免密读取，未产生数据订阅费。它们都缺少 Amazon ASIN。付费前先让供应方用同一组已知变体演示匹配，并书面说明存储、派生比较、官网和扩展的使用范围。

## 一、两个官方接口的实测结果

通过 [EPA Envirofacts 下载页](https://www.epa.gov/enviro/download-additional-envirofacts-datasets) 的[英文 JSON](https://data.epa.gov/efservice/t_safer_choice_and_design_for_the_environment/JSON) 读到 5,094 行。Safer Choice 4,973 行，DfE 121 行。Safer Choice 中有 2,653 行消费品，仅保留合作方年度审核状态明确为真的 2,569 行。其余 84 行状态为空，暂留待核，不能据此断言认证失效。再筛选洗衣剂子类。

通过 [ENERGY STAR 空气净化器 V3.0](https://data.energystar.gov/Active-Specifications/ENERGY-STAR-Certified-Room-Air-Cleaners-V3-0/gaa3-swy6) 的 [JSON 接口](https://data.energystar.gov/resource/gaa3-swy6.json) 读到 256 行，253 行市场包含美国。官方说明[每日更新](https://www.energystar.gov/products/productstr)。以下均为本次快照。

| 计数口径 | Safer Choice 家用洗衣剂 | ENERGY STAR 美国空气净化器 |
| --- | ---: | ---: |
| 筛选后行数 | 341 | 253 |
| 去重名称组（公司＋产品名，或品牌＋型号） | 143 | 245 |
| 至少有一个标准长度且校验通过的条码的行数 | 218 | 161 |
| 标准长度、校验通过、去重的条码 | 182 | 350 |
| 其中在全表仅关联一个名称组的条码 | 177 | 315 |
| 至少有一个上述无歧义条码的名称组 | 85 / 143（59.4%） | 127 / 245（51.8%） |
| 若额外允许非标准长度补零后校验，供人工排查 | 107 / 143（74.8%） | 127 / 245（51.8%） |

**这些比例只衡量在源表中能找到多少条码线索。** 一种名称可能包含多种包装，一个型号也可能以多个品牌名出现。这里没有 Amazon 在售商品的抽样分母，无法据此估计 ASIN 命中率、准确率或可发布商品数。两表都偏向已认证商品，缺席不等于低分。

### 条码容易出错的地方

- EPA 的 `upcs` 和 `gtins` 是 JSON 数字，洗衣剂中 71 行的 UPC 值少于 12 位。可能缺前导零或有录入问题。原值、原字段、补零候选和核验状态分别保存，不自动修复入库。
- ENERGY STAR 可用分号分隔多个 UPC。美国样本中 16 行型号含通配符 `*`。即使条码通过校验也会遇到多对一或一对多。例如数据集记录 4690234 和 4690254 的同一条码对应两个品牌和型号。先隔离，核对别名、市场和销售包装。
- 统一比较时参考 [GS1 补零规则](https://support.gs1.org/support/solutions/articles/43000734355-what-is-the-required-format-of-gtin-in-gs1-edi-standards-)和[校验位](https://www.gs1us.org/tools/check-digit-calculator)。校验通过只说明数字结构相符。不要把非零箱规指示位删掉，也不要把单包条码直接用于整箱。

### 为什么建议用空气净化器测试数值比较

253 行美国市场记录均有品牌、型号、适用面积、PM2.5 CADR、综合能效因子（IEF）和年用电量。按 [ENERGY STAR 选购说明](https://www.energystar.gov/products/air_cleaners)，应先匹配面积和洁净空气输出能力，再比较能效。下表两款的烟尘 CADR 都是 301 cfm，PM2.5 CADR 都是 299 cfm。

| [官方数据](https://data.energystar.gov/resource/gaa3-swy6.json)中的 LEVOIT 型号 | 记录 ID | 适用面积 | IEF（cfm/W） | 年用电量（kWh） |
| --- | --- | ---: | ---: | ---: |
| LAP-C511S-WUS | 4682774 | 467 ft² | 9.0 | 194 |
| LAP-C541S-WUS | 4743314 | 467 ft² | 9.3 | 188 |

在这组测试条件下，第二款年用电量低 6 kWh，约 3.1%。实际电耗随使用方式变化。两款还未核实 Amazon 销售规格，未评估滤芯、制造或运输，不能从中推出整机生命周期优劣或碳减排量。

### 洗衣剂可以展示什么

[EPA 的认证说明](https://www.epa.gov/saferchoice/learn-about-safer-choice-label)涵盖成分、性能、包装等要求。[无香为附加认证](https://www.epa.gov/saferchoice/standard)。本次洗衣剂 341 行中 128 行无香字段为真，213 行为空。空值只能显示未核实。不能推断含香，也不能据此给毒性或碳足迹打分。品牌、配方、香型、浓度、包装数量和可洗次数需要分别核对。

## 二、现有复印纸样本能否匹配

[本地样本](amazon-us-letter-catalog.json)有 30 条候选，其中 9 条有结构化资料，8 条可按现有规则算分，按品牌与 MPN 去重只剩 7 个型号。8 条中仅 1 条有包装证据。以下核对仅用于研究，未改核验日期。网络检索可见的 Amazon 页面是历史快照，无法确认当前选中变体、库存和展示权限。

| ASIN | 证据链 | 下一步 |
| --- | --- | --- |
| [B000GLU6AW](https://www.amazon.com/dp/B000GLU6AW) | 页面快照的 GTIN 与 [Office Depot](https://business.officedepot.com/a/products/125420/Boise-ASPEN-100-Multi-Use-Printer/) 的 UPC 842356069221 归一后相同。型号 054922-CTN，5,000 张，对应 [Boise 规格表](https://westworldpaper.com/wp-content/uploads/Boise-ASPEN-Multi-Use-Spec-Sheet.pdf) | 优先复核美国站当前整箱变体。包装仍未知 |
| [B00U0377LW](https://www.amazon.com/dp/B00U0377LW) | 快照 GTIN 与 [Hammermill 规格表](https://resources.hammermill.com/hubfs/HAM%20Great%20White%2030%20S.Sheet-2.24.pdf)中 86710 的整箱 UPC 780366067106 相符，5 包共 2,500 张 | 复核 [86710C](https://hammermill.com/products/great-white-30-recycled-paper-20lb) 后缀和包装证据，旧第三方索引曾失效 |
| B00154Z0L4 | [Iowa 采购表](https://bidopportunities.iowa.gov/Home/ShowContractDocument/c503d678-675f-4763-9ca3-dd1efaf21675) C011 能关联 054901-CTN，但 C089 在另一品牌需求行也列了同一替代 ASIN。另有 [Boise 的 PCR 说明](https://www.boisepaper.com/product/boise-aspen-multi-use-copy-30/) | 核对实际供应品栏和包装。不要把每行需求型号都映射到供应 ASIN |
| B009R5JB0E | 本地将其归并为 054901-CTN，现有依据主要是条码索引 | 与上一条独立核验，保留同型号去重测试 |
| B079DH1YGT、B008HTG4AQ | 同一份 Hammermill 规格表分别列出 86820 和 86700 的 3 包、10 包销售规格 | 核对 ASIN 与外箱 UPC，不能只凭系列名合并 |
| B000J05ETS、B009ZMP31K | [首轮验收](2026-11-26.md)记录了打孔变体或历史采购映射风险 | 分别确认无孔 5,000 张、单包 500 张 |
| B002VLBPYQ（新增候选研究） | [零售商](https://www.govets.com/boise-312-103610.html)将 055011 与单包和相关 ASIN 关联，Boise 规格表列有每包 500 张、每箱 10 包，[厂商](https://www.boisepaper.com/recycled-vs-non-recycled-paper-do-you-dare2compare/)支持该系列 50% PCR | 保留为装量歧义测试，不计入 8 条可评分样本 |

本轮逐一尝试核对原 8 条 ASIN，只有前两条能从检索快照读到可交叉检查的条码和装量。另 6 条没有获得足够的美国站页面信息。检索失败不能判定商品下架。

[EPA CPG](https://www.epa.gov/smm/comprehensive-procurement-guidelines-paper-and-paper-products) 对复印纸的 30% 建议可用于解释采购基准。[Green Seal GS-7](https://greenseal.org/standards/gs-7-printing-and-writing-paper/) 可供研究纸品指标。两者均不能单独证明某个 ASIN 的实际 PCR，也没有直接指定 EcoPick 的 90/10 权重。

## 三、授权与成本决策

按美国市场评估。下列为接入建议，未取得单独的商业授权。数据事实、原文、图片、认证标志、衍生分数和商品外链分别判断。

| 来源 | 获取方式与费用 | EcoPick 使用边界 |
| --- | --- | --- |
| EPA 与 ENERGY STAR | 本次 JSON 接口均无需密钥。ENERGY STAR [数据集元数据](https://data.energystar.gov/api/views/gaa3-swy6)列出 [EPA 开放数据许可](https://edg.epa.gov/EPA_Data_License.html) | 在美国，EPA 自制数据原则上适用默认公开政策，另有声明时从其规定。Safer Choice 本次未找到同等明确的表级许可声明。按 [EPA 免责声明](https://www.epa.gov/web-policies-and-procedures/epa-disclaimers)区分第三方材料，保留来源，不复制商标、整页或文案，不暗示官方背书 |
| [Green Seal 目录](https://certified.greenseal.org/directory) | 有 [API 申请及使用条款](https://greenseal.org/terms/)，每个实现单独申请，可能限流，未确认费用 | 申请前确定官网与扩展是否分开计、字段中是否含 GTIN、允许缓存多久、能否用于衍生比较和公开展示 |
| [USDA BioPreferred](https://www.biopreferred.gov/BioPreferred/faces/catalog/Catalog.xhtml) 与 [FSC](https://search.fsc.org/en/) | 可查目录，批量使用与价格待确认 | USDA 区分采购资格自报和第三方验证。FSC 先查持证主体和范围，另核对具体商品声明。生物基含量或持证状态均不能替代 PCR |
| [Verified by GS1](https://support.gs1.org/support/solutions/articles/43000734112-who-is-using-verified-by-gs1-is-verified-by-gs1-used-by-marketplaces-) | 公开服务每天最多 30 次免费查询。[美国单席](https://store.gs1us.org/product-view-use/p)每年 500 美元起，[API 加购](https://store.gs1us.org/add-on-api/p)标价 6,500 美元起 | [免费查询条款](https://www.gs1.org/docs/verified-by-gs1/public-verified-by-gs1-tou.pdf)限定内部使用。两项起价合计约 7,000 美元，采购前确认计费周期及再展示权。主要验证贸易标识，未确认可提供 ASIN 对照 |
| Amazon Creators API | [接入文档](https://affiliate-program.amazon.com/creatorsapi/docs/)列出通过 Creators API 使用 PA API 需近 30 天至少 10 笔合格销售。[ExternalIds](https://affiliate-program.amazon.com/creatorsapi/docs/en-us/api-reference/resources/item-info)可含 UPC 和 EAN | [Associates 政策](https://affiliate-program.amazon.com/help/operating/policies)对内容的分析、提取和再利用要求事先明确书面批准，参与要求第 5 节还限制客户端软件内的内容和链接。不能因拿到密钥就将内容接入扩展或评级库。该政策针对参与者，不能据此推断所有独立扩展都被禁止 |

**试点预算。** 先用已有资料和公开接口，新增数据订阅预算为 0 美元。人员成本另计。以 30 个变体、每个两人各审 10–20 分钟假设，初审约 10–20 人时，未计争议复核、授权沟通及后续更新。记录实际耗时后再估算扩大目录的成本。

**扩展发布。** 默认只传用户正在查询的商品标识及必要规格，不收集整页和历史记录。依照 [Chrome Web Store 政策](https://developer.chrome.com/docs/webstore/program-policies/policies?hl=en)在商店与界面明确用途。首期不注入返佣链接，后续另核对[联盟广告政策](https://developer.chrome.com/docs/webstore/program-policies/affiliate-ads)和平台授权。按 [FTC Green Guides 摘要](https://www.ftc.gov/business-guidance/resources/environmental-claims-summary-green-guides)把结论限定在已核实指标，明确评级由 EcoPick 制定。

## 四、建议进入开发的第一步

先做内部审核表和导入前检查。保留网址、原始条码、规范化 GTIN、品牌、原始 MPN、型号别名依据、装量、市场、ASIN、来源日期和复核人。分别记录身份匹配、各环境属性证据、官网与扩展展示权限、外链权限。缺一项只影响相应结论或入口。

- **拦住误发布。** [real-catalog.ts](../../scripts/real-catalog.ts) 当前按 `expected !== null` 选样，统一给两个入口展示权限，`--approved` 会切换批次标记与规则。样本中的身份来源和待核说明没有随批次强制复核。建议把「可以算分」与「允许发布」分开，未通过身份与渠道复核的记录仅供内部检查。
- **同时验证官网和扩展。** 对同一变体分别做官网粘贴和扩展选中测试。记录精确匹配、待核、错配和未覆盖，另测装量切换与同型号别名。单独统计可追溯评分数和有可比候选的比例。保留[现有 P0 验收目标](../spec.md#发布)。
- **扩大前调整数据路径。** 当前[导入校验](../../src/worker/validation.ts)限制 100 条销售规格，[请求体](../../src/worker/index.ts)上限 768 KiB，[查询](../../src/worker/repository.ts)读取整批记录，一个批次绑定一个评分规则。先把外部快照和待审记录独立存放。接入第二品类前支持按品类选规则、按平台与销售规格查记录、按可比参数缩小候选集。不要直接把数千行原始数据塞进线上批次。

## 附录 · 复算条码覆盖率

下面的 Python 3 脚本只读两个公开接口，不需要项目密钥。先去除名称首尾空格并统一大小写，避免自动合并近似名称。先用整张源表建立宽松的冲突索引，包含非标准长度补零候选，再在目标子集分别数标准长度和宽松候选。这样即使名称冲突来自目标子集以外，也不会把条码算作唯一指向。多条码用分号拆分。所有口径均排除全零和校验位错误的值。

本次原始响应 SHA-256 分别为 `0532bf4b50412bde31815ccbbc4cc476f3d3177d0896c60799ac4a2fe4c46840`（EPA）与 `44d491da4aa3295f03d13cc1ff8f803b9d45bf1868b5ea75f8b500146a2507b4`（ENERGY STAR）。源表持续更新，排序变化也会改变摘要。未将原始数据集复制进仓库。

```python
import hashlib, json, re, urllib.request
from collections import defaultdict

def load(url):
    with urllib.request.urlopen(url, timeout=45) as response:
        raw = response.read()
    print(hashlib.sha256(raw).hexdigest())
    return json.loads(raw)

def codes(values, strict):
    for value in values:
        raw = str(value).strip()
        if not re.fullmatch(r"[0-9]{8,14}", raw) or int(raw) == 0:
            continue
        if strict and len(raw) not in (8, 12, 13, 14):
            continue
        key = raw.zfill(14)
        if sum(int(n) * (1 if i % 2 else 3) for i, n in enumerate(key)) % 10 == 0:
            yield key

def report(source, rows, fields, values):
    def name(row):
        return tuple(row[f].strip().casefold() for f in fields)
    index = defaultdict(set)
    for row in source:
        for key in codes(values(row), False):
            index[key].add(name(row))
    print("source / sample / names", len(source), len(rows), len(set(map(name, rows))))
    for strict in (True, False):
        groups = [(name(r), set(codes(values(r), strict))) for r in rows]
        keys = set().union(*(ids for _, ids in groups))
        unique = {key for key in keys if len(index[key]) == 1}
        print("strict", strict, "rows / codes / unambiguous codes / names with one or more",
              sum(bool(ids) for _, ids in groups), len(keys), len(unique),
              len({label for label, ids in groups if ids & unique}))

epa = load("https://data.epa.gov/efservice/t_safer_choice_and_design_for_the_environment/JSON")
laundry = [r for r in epa if r["program"] == "Safer Choice" and r["category"] == "Consumer Product"
           and r["company_in_good_standing"] is True and r["sector"] == "Laundry Products : Laundry Detergents"]
report(epa, laundry, ("company_name", "product_name"), lambda r: (r["upcs"], r["gtins"]))
air = load("https://data.energystar.gov/resource/gaa3-swy6.json?$limit=50000")
us = [r for r in air if "United States" in r["markets"]]
report(air, us, ("brand_name", "model_number"), lambda r: r.get("upc", "").split(";"))
```
