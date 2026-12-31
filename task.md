# 改动记录

记录规则见 [AGENTS.md](AGENTS.md)。

## 2026-11-26 · 文档 · 添加 agent 协作规则

- 新增 `AGENTS.md`，写入 `task.md` 改动记录规则和界面文案规则，并按本项目的目录、验证命令和 staging/生产环境做了调整。
- 新增 `CLAUDE.md`，通过 `@AGENTS.md` 引用同一份规则，避免两处内容不一致。
- 新增本文件并记下第一条。
- 未运行 typecheck、test 或 build：本次只改了文档，没有改代码。

## 2026-11-26 · 功能 · 定下正式评分规则 1.0.0 并整理首批真实商品目录

- 按 EPA CPG、Green Seal GS-7 和 Paper Calculator 等文献定下规则 1.0.0：纤维 90%、包装 10%，A/B/C/D 最低分 90/45/27/11。代码在 `src/worker/domain.ts` 的 `PAPER_PROFILE_V1`，公式、依据和算例见 [algorithm_log.md](algorithm_log.md)，并同步了 `docs/spec.md`、`README.md` 和 `AGENTS.md`。
- 新增 `scripts/real-catalog.ts` 和 `scripts/export-real-catalog.ts`，把 [首批验收](docs/acceptance/2026-11-26.md) 中出分的 8 条商品整理成导入批次；默认输出 staging 草稿（规则 0.1.0），`--approved` 输出规则 1.0.0 的生产批次。
- `pnpm typecheck`、`pnpm test`（19 项）和 `pnpm build` 通过；新测试用内存 D1 验证生产导入后 8 条商品的等级和分数。
- 只是配置草稿：批次尚未导入 staging 或生产，正式站目录仍为空。

## 2026-11-28 · 功能 · 真实商品目录导入命令

- 新增 `scripts/import-real-catalog.ts`：自动读取目标环境当前批次号，导入真实商品批次后逐条查询并确认都已出分；只接受本地、`ecopick-staging` 和正式域名，正式域名只接受 `--approved`，支持 `--exclude` 和 `--dry-run`。`scripts/real-catalog.ts` 增加排除 ASIN 的选项，README 补充用法。
- 在本地 `wrangler dev`（`APP_ENV=production`，独立 D1）验证：规则 1.0.0 的 8 条商品导入成功，等级与 [algorithm_log.md](algorithm_log.md) 一致，重复导入返回 unchanged，草稿批次被拒绝；浏览器中示例和粘贴链接都显示评级、证据和规则名。
- `pnpm typecheck`、`pnpm test`（19 项）通过。
- 尚未导入 staging 或正式站：需要对应环境的管理员密钥。

## 2026-11-28 · 功能 · 官网图标、评分说明和示例链接

- 新增 `public/favicon.svg`，用页眉同款绿叶作为浏览器标签图标，`index.html` 引用。
- 新增 `src/web/Method.tsx`，把 How we rate 扩展为公式、两项指标的计分方式、A–E 分档表（含各档对应的 PCR 和 EPA/Green Seal 30% 线）、包装未知时的分数区间算例、证据 90 天有效期和不覆盖的范围。内容由当前规则的权重和分档线计算；目录为空时按正式规则 1.0.0 展示，不再空白。
- `GET /api/v1/examples` 的 `methodology` 增加 `version` 和 `thresholds`，同步 `src/shared/contracts.ts`、`openapi.json` 和 `tests/worker.test.ts`。输入框下的示例改为显示商品名和 `amazon.com/dp/ASIN` 的卡片，点击即填入链接并查询。
- `pnpm typecheck`、`pnpm test`（19 项）和 `pnpm build` 通过。本地 `wrangler dev`（`APP_ENV=production`，独立 D1，导入规则 1.0.0 批次）在 1440px 和 375px 宽度下检查：示例 Boise ASPEN 100 返回 A 90–100，无横向滚动。正式站目录仍为空，所以线上暂时不会显示示例卡片。

## 2026-11-28 · 功能 · 评分说明区改为整宽排版

- `src/web/Method.tsx` 和 `src/web/style.css`：How we rate 区从左窄右长的两栏改为三行，左下角不再留空。第一行左侧是标题和简介，右侧是公式和规则版本；第二行左侧是两项权重，右侧是 A–E 分档表（去掉重复的 Grades 小标题，表格保留屏幕阅读器标题）；第三行是分数区间、证据和不覆盖范围三栏。900px 以下前两行改为单栏，690px 以下全部单栏。
- `pnpm typecheck`、`pnpm test`（19 项）和 `pnpm build` 通过。在本地 `wrangler dev`（`APP_ENV=production`，已导入规则 1.0.0 批次）下检查了 1440px、800px 和 375px 宽度：公式框与分档表左对齐，没有横向滚动。

## 2026-11-28 · 配置 · 环境变量示例文件

- 新增 `.env.example`，列出脚本用的 `ECOPICK_LOCAL_ADMIN_API_KEY`、`ECOPICK_STAGING_ADMIN_API_KEY`、`ECOPICK_PRODUCTION_ADMIN_API_KEY`，以及注释掉的 `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`；`.gitignore` 放行该文件，`.env` 仍被忽略。`.dev.vars.example` 补充可覆盖的 `APP_ENV`、`ENABLE_EXTENSION_LOOKUP`、`ENABLE_OFFICIAL_OFFERS` 和 `ENABLE_RECOMMENDATIONS`。
- 新增 `scripts/load-env.ts`，由 `import-real-catalog.ts`、`seed-demo.ts` 和 `audit-real-catalog.ts` 引入，自动读取 `.env`：shell 中已有的值优先，空值跳过。README 补充两份文件的用途和正式站密钥的设置方式。
- `pnpm typecheck` 和 `pnpm test`（19 项）通过；用临时 `.env` 验证了读取、空值跳过和 shell 优先，测试后已删除。未运行 `pnpm build`：没有改网站或扩展代码。

## 2026-12-12 · 配置 · 忽略 Playwright MCP 本地日志

- 在 `.gitignore` 加入 `/.playwright-mcp/`，保留已有日志。按 `.env.example` 创建本地 `.env`，密钥留空。
- 通过 `git check-ignore -v` 和 `git status --ignored` 确认日志和 `.env` 均被忽略。只调整 Git 忽略规则和本地配置，未运行 typecheck、test 或 build。

## 2026-12-12 · 规格 · 优先在购物页面提供有证据的环保比较

- 更新 [产品与工程规格](docs/spec.md)，将 Chrome 扩展设为首要入口，明确官网、分品类评级和 AI 辅助审核的职责。沿用复印纸规则 1.0.0。
- 将环境比较与报价分开，写明候选排序、证据不足和缺价时的展示方式，以及真实商品页验收和分阶段发布目标。未修改运行代码或部署环境。
- 核对文档链接、README 锚点和 OpenAPI 字段，用本地评分函数复算两款 Boise 示例，并确认现有逻辑在无报价时仍返回空候选。仅修改规格，未运行 typecheck、test 或 build。

## 2026-12-12 · 功能 · 官网粘贴查询与无报价环保比较

- 官网支持完整 Amazon.com 链接、示例显示格式和 ASIN，编辑时取消旧请求并清空结果。在 README 和规格中补充本地复查和回归步骤。
- `src/worker/domain.ts` 按环保评级与证据排序，报价仅用于价格展示和价差计算。官网和扩展共用再生纤维差异文案，更新 OpenAPI、测试和目录验收脚本。评分规则不变。
- `pnpm typecheck`、`pnpm test`（22 项）、`pnpm build`（独立网页输出目录）通过。用本地 Wrangler dev 和独立 D1 验证[官网查询与无报价比较](docs/acceptance/2026-12-12.md)。未部署至 staging 或生产，未实测 Amazon 页面上的扩展。

## 2026-12-12 · 文档 · 美国环保商品数据源与 Amazon 商品匹配调研

- 新增[数据源调研报告](docs/acceptance/2026-12-12-data-sources.md)，记录官方接口、标识匹配、费用与授权范围、现有复印纸样本复核和接入建议。
- 用两份官方接口响应复跑报告附录的统计脚本，核对摘要、统计结果和本地链接。仅新增研究文档，未改业务代码、导入目录或部署，未运行 typecheck、test 或 build。

## 2026-12-12 · 功能 · 本地商品身份与证据审核后台

- 新增 `review/` 独立 Worker、管理界面与本地 D1 迁移，支持搜索与新增商品、核对条码和装量、记录证据与渠道授权、查看审核历史。公开目录和评分规则不变。
- 在 `package.json` 和 README 增加本地启动方式，补充类型检查范围及 `tests/review.test.ts` 的版本冲突、条码冲突与权限校验。
- `pnpm typecheck`、`pnpm test`（25 项）、`pnpm build:review`、`pnpm build`（独立网页输出目录）通过。已用本地 Wrangler dev 和独立 D1 完成[后台验收](docs/acceptance/2026-12-12-review.md)，未部署至 staging 或生产。

## 2026-12-12 · 功能 · 同步 ENERGY STAR 空气净化器并比较能耗

- 新增 `review/air.ts`、本地快照表及审核接口，读取官方数据和元数据，校验完整性，标识跨型号条码冲突。失败时保留上次成功的快照。
- 后台加入空气净化器查询、面积筛选、双机比较和按需刷新，在 README 说明缓存策略及范围。未修改评分规则或公开目录。
- `pnpm typecheck`、`pnpm test`（27 项）、`pnpm build:review`、`pnpm build`（独立网页输出目录）通过。已用本地 Wrangler dev 和独立 D1 完成[真实数据同步与比较验收](docs/acceptance/2026-12-12-energy-star.md)，未部署至 staging 或生产。

## 2026-12-12 · 功能 · Amazon 空气净化器与 ENERGY STAR 候选匹配

- 在 `review/` 增加身份字段解析、候选匹配、待核验线索版本表和后台界面。每次按当前官方快照匹配，隔离冲突与不完整线索。
- 新增 `pnpm build:preview` 用于本地官网粘贴查询和跳转复核，更新 README。公开评分、生产接口和扩展保持原状。
- `pnpm typecheck`、`pnpm test`（30 项）、后台和官网预览构建、`pnpm build`（独立网页输出目录）通过。用本地 Wrangler dev 和独立 D1 完成[匹配与官网回归验收](docs/acceptance/2026-12-12-air-matching.md)，未部署至 staging 或生产。

## 2026-12-12 · 功能 · Chrome 扩展预览自动匹配空气净化器

- 新增独立的 `pnpm build:extension:preview`，从当前变体提取品牌、型号与条码，在扩展内匹配本机官方快照，面板显示候选指标和来源。保留正式扩展权限与复印纸评分规则。
- 在 `review/worker.ts` 增加只读快照接口，补充 `tests/extension-check/` 回放页、自动化测试和 README。
- `pnpm typecheck`、`pnpm test`（34 项）、`pnpm build:review`、`pnpm build:extension:preview`、`pnpm build`（独立网页输出目录）通过。使用本地 Wrangler dev 与独立 D1 完成[扩展回放验收](docs/acceptance/2026-12-12-extension-air.md)。未在 Chrome 实机安装，未部署至 staging 或生产。

## 2026-12-12 · 功能 · 隔离 Chromium 扩展验收与官方快照一致性检查

- 新增 `tests/extension-check/chromium.mjs` 和 `coverage.ts`，用隔离浏览器加载预览扩展并检查匹配逻辑。默认仅用本地数据，公开商品文档检查须显式开启。
- `pnpm typecheck`、`pnpm test`（34 项）和 `pnpm build:extension:preview` 通过。本地 Wrangler dev、D1 和隔离 Chromium 的结果见[追加实测](docs/acceptance/2026-12-12-extension-air.md)。真实商品详情受限。仅新增测试与验收文档，未重复构建正式站，未部署或推送。

## 2026-12-12 · 功能 · 官网首页聚焦商品查询与评级比较

- 在 `src/web/App.tsx` 将大图双栏改为居中查询框和可点击示例。点击后才读取剪贴板，支持手动输入、清空与连续查询，保持本地解析和仅提交商品标识的流程。
- 在 `src/web/AnalysisResult.tsx` 和 `src/web/style.css` 前置纤维和包装信息，增加分数区间条、评级配色、查询与证据展开动效，适配窄屏和减少动态效果偏好。评分规则未变。
- `pnpm typecheck`、`pnpm test`（34 项）、`pnpm build:preview` 和 `pnpm build`（独立网页输出目录）通过。通过本地 Vite 预览连接现有 Wrangler dev，验证带参数链接、ASIN、示例、错误后重新粘贴、证据展开和桌面及窄屏显示。未部署到 staging 或生产。

## 2026-12-12 · 文档 · 官网文案面向多品类商品比较

- 更新 `index.html` 和 `src/web/` 的页面标题、摘要、首页、评分说明和查询提示，突出商品环保评级与同类比较。查询框下方说明当前试点范围，复印纸评分依据和实际支持范围未变。
- `pnpm typecheck`、`pnpm test`（34 项）、`pnpm build:preview` 和 `pnpm build`（独立网页输出目录）通过。已在本地预览核对桌面和手机布局，未部署。

## 2026-12-19 · 功能 · Chrome 扩展直接识别六类新品并保存本机待审核记录

- 在 `extension/src/discovery.ts`、`content.ts` 和面板中读取 Amazon.com 所选变体的身份和分品类规格，覆盖复印纸、空气净化器、LED 灯泡、显示器、冰箱与洗衣机。页面信息标为未核实，保留原复印纸评分和空气净化器预览匹配。
- 增加手动保存、可选自动保存、按 ASIN 去重和冲突保护。工具栏打开本机列表，可检索、筛选、导出及逐条移除。更新 README、规格和官网隐私说明，未新增权限、修改 Worker/D1 或发布。
- `pnpm typecheck`、`pnpm test`（37 项）、`pnpm build`（独立网页输出目录）、`pnpm build:preview`、`pnpm build:extension:preview` 通过。见[隔离 Chromium 模拟商品页验收](docs/acceptance/2026-12-19-discovery.md)，未在真实 Amazon 页面验收。

## 2026-12-19 · 功能 · 原生侧边栏、云端新品提交及身份审核

- 修改 Chrome 扩展入口，工具栏打开原生侧栏，跟随当前标签和变体。保留本机管理页，新增逐条确认、侧栏会话自动提交与审核状态查询。
- 新增主 Worker 新品与审核 API、D1 迁移、主站 /review 和四类 ENERGY STAR 候选匹配。独立审核密钥、去重补缺和版本校验保护目录。更新配置、OpenAPI、规格和使用说明，正式评分规则未变。
- `pnpm typecheck`、`pnpm test`（40 项）、`pnpm build`（独立网页输出目录）、`pnpm build:preview` 和 `pnpm build:extension:preview` 通过。见[本地 Wrangler dev、D1 与 Chromium 验收及官方同步限制](docs/acceptance/2026-12-19-cloud.md)。未部署、迁移远端数据库或发布扩展。

## 2026-12-19 · 功能 · 发布侧栏使用指南与生产云端审核服务

- 在 `src/web/` 增加首页入口和中英文使用指南，用显示器示例说明本机保存、云端提交和评级范围。更新 README 与审核密钥配置示例。
- 修复 `src/worker/energy.ts` 的上游请求、完整性检查和显示器字段识别，在审核页显示同步失败原因。已迁移生产 D1，部署生产 Worker、官网及定时任务，完成四类数据初次同步。
- 类型检查、40 项测试、生产构建和线上 Chromium 验收通过，见[生产验收记录](docs/acceptance/2026-12-19-production.md)。扩展已打包供手动加载，未发布至 Chrome 应用商店。

## 2026-12-25 · 功能 · Amazon 悬浮预览、原生侧栏改版与 LED 光效试评分

- 在 `extension/src/floating.ts`、`panel.ts` 和 `side.ts` 等文件实现右侧叶子、拖动、悬停、自动弹出与收起、固定、偏好和侧栏联动。评分置顶，保留复印纸区间、等级下限和证据。
- 在 `src/worker/domain.ts` 新增独立 LED 光效试算 0.1.0，扩展在本机计算，未核实值不写入正式评级。更新 `algorithm_log.md`、规格、README 与中英文指南。
- `pnpm typecheck`、`pnpm test`（41 项）、`pnpm build`（独立网页输出目录）、`pnpm build:extension:preview` 和[隔离 Chromium 验收](docs/acceptance/2026-12-25-floating.md)通过。仅使用本地测试和模拟响应，未运行 Wrangler dev 或 D1，未部署至 staging 或生产，生产纸品查询开关未改。

## 2026-12-25 · 功能 · 商品页入口仅保留叶子，点击查看评分

- 修改 `extension/src/floating.ts`、`panel.ts` 和 `panel-style.ts`，收起时移除等级、文字及拖动手柄，直接拖动叶子调整高度。点击或键盘激活后才展示详情，移除自动弹出和悬停展开。评分规则未改。
- 同步 README、规格和官网中英文指南，更新扩展测试。`pnpm typecheck`、`pnpm test`（41 项）、`pnpm build`（独立网页输出目录）、`pnpm build:extension:preview` 与[隔离 Chrome 复测](docs/acceptance/2026-12-25-floating.md)通过。使用模拟商品页，未部署或发布。

## 2026-12-25 · 修复 · 叶子直开原生侧栏与未支持商品提示

- 在 `extension/src/content.ts`、`side-state.ts`、`side.ts` 等文件分开识别商品页与品类。在有效 Amazon.com 商品链接上保留入口，按情况提示品类暂不支持、缺少详情或规格不明确。扩展版本升至 0.1.1，补齐 /gp/aw/d/ 路径。
- 放大叶子并使用独立六点拖柄，点击直开原生侧栏。打开失败或连接超时显示页内结果、提示和重试入口。同步 README、规格、中英文指南和浏览器测试。
- `pnpm typecheck`、`pnpm test`（41 项）、`pnpm build`（独立网站输出目录）、`pnpm build:extension:preview` 及[隔离 Chrome 模拟商品页复测](docs/acceptance/2026-12-25-floating.md)通过。未在真实 Amazon 页面验收，未部署或发布。

## 2026-12-25 · 修复 · 叶子先打开商品小卡片，按需进入详情侧栏

- 更新 `extension/src/floating.ts`、`panel.ts` 和 `panel-style.ts`，点击叶子先显示商品信息及评分或识别提示。设置与关闭放在卡片顶部，选择详情按钮后才请求原生侧栏。连接失败保留卡片并允许重试。
- 更新扩展版本至 0.1.2，同步使用指南、规格和测试。`pnpm typecheck`、`pnpm test`（41 项）、`pnpm build`（独立网页输出目录）、`pnpm build:extension:preview` 与[隔离 Chrome 模拟页复测](docs/acceptance/2026-12-25-floating.md)通过。未部署或发布。

## 2026-12-25 · 修复 · 避免其他购物浮层截获叶子点击

- 在 `extension/src/panel.ts`、`panel-style.ts` 和 `floating.ts` 将叶子和拖柄置于独立的浏览器顶层，在外部点击或焦点进入 iframe 时收起小卡片。保留点击预览、按需打开详情，扩展升至 0.1.3。
- 新增仅供测试的购物浮层扩展。通过 `pnpm typecheck`、`pnpm test`（41 项）、`pnpm build`（独立网页输出目录）、`pnpm build:extension:preview` 和[隔离 Chrome 双扩展对照测试](docs/acceptance/2026-12-25-floating.md)。未在真实 Honey 与 Amazon 环境验收，未部署或发布。

## 2026-12-25 · 修复 · 下调商品页叶子的默认位置

- 在 `extension/src/floating.ts` 将默认位置调至视口高度的 32%，距顶部最多 252 px。拖动后在当前页面保留手动位置，继续避让购买按钮。扩展版本升至 0.1.4。
- 更新 `tests/extension-check/discovery.mjs` 的窗口缩放和拖动检查。通过 `pnpm typecheck`、`pnpm test`（41 项）、`pnpm build`（独立网页输出目录）、`pnpm build:extension:preview` 和[隔离 Chrome 复测](docs/acceptance/2026-12-25-floating.md)。未在真实 Honey 和线上 Amazon 环境验收，未部署或发布。

## 2026-12-25 · 功能 · 将 Amazon 商品识别扩展至 55 类并增加单项环境评级

- 在 `src/shared/products.ts`、`extension/src/categories.ts` 和 `discovery.ts` 增加日用纸品、清洁个护、家电与消费电子等类别及规格校验。扩展升至 0.2.0，同步审核接口、使用指南和[品类清单](docs/supported-categories.md)。
- 在 `src/worker/domain.ts`、`energy.ts` 和扩展评分组件区分材料占比、流量降幅试算与审核型号的净化器能效评级。版本、公式和依据见[算法记录](algorithm_log.md)。增加品类清单一致性、边界和浏览器回归。
- `pnpm typecheck`、`pnpm test`（49 项）、`pnpm build`（独立网站目录）、`pnpm build:extension:preview`、隔离 Chrome 与本地 Wrangler dev 和 D1 验证通过，详见[验收记录](docs/acceptance/2026-12-25-categories.md)。未部署或发布。

## 2026-12-25 · 功能 · 扩展至 85 类并核验环保声明

- 扩展升至 0.3.0。在 `src/shared/products.ts`、`extension/src/categories.ts` 和 `discovery.ts` 新增 30 类及参数校验，同步[品类清单](docs/supported-categories.md)、官网、规格和 OpenAPI。
- 在小窗和详情侧栏逐条显示环保声明的核验状态、依据和可用来源。新增独立[核验规则 1.0.0](algorithm_log.md)，保留现有评分。审核页、Worker 和 `0003_claim_evidence.sql` 支持登记及撤销来源。
- 通过 `pnpm typecheck`、`pnpm test`（54 项）、`pnpm build`（独立网页目录）、预览构建、标准包校验、隔离 Chrome 及本地 Wrangler dev 和 D1 测试。详见[验收记录](docs/acceptance/2026-12-25-claims.md)。未部署或发布。

## 2026-12-25 · 功能 · 引入 WaterSense 和 Safer Choice 审核候选库

- 新增 `scripts/import-epa.ts`、数据筛选脚本与 `0004_evidence_candidates.sql`，导入两份 EPA 快照到独立本地 D1，生成离线检索页。候选匹配规则见[算法记录](algorithm_log.md)。
- 待审队列按型号或条码给出候选来源，审核员确认后可加入证据。同步 OpenAPI 与说明文档，保留原有公开核验与评分规则。
- 通过 `pnpm typecheck`、`pnpm test`（57 项）、`pnpm build`（独立网页目录）、预览构建、本地 Wrangler dev 和 D1 回读及隔离 Chrome 验收。详见[验收记录](docs/acceptance/2026-12-25-epa.md)。未部署或发布。

## 2026-12-25 · 功能 · 在 Amazon 商品页本地匹配 EPA 待核实资料

- 扩展 0.3.1 通过 `src/shared/epa.ts` 复用候选规则，由后台按需读取随包索引。小窗与侧栏显示待核实记录、日期和来源，同项已审核证据优先。见[规则记录](algorithm_log.md)。
- 导入脚本新增 `--extension`，基于本地 D1 导入的同批资料生成精简索引。同步规格和更新说明。通过 `pnpm typecheck`、`pnpm test`（60 项）、独立目录 `pnpm build`、标准及预览扩展构建、压缩包和[隔离 Chrome 验收](docs/acceptance/2026-12-25-epa-extension.md)。未部署或发布。

## 2026-12-25 · 功能 · 显示 Amazon 商品名和主图并匹配 AirPods Pro 3 环境报告

- 扩展升至 0.3.2。在 `extension/src/product-preview.ts`、`content.ts`、`panel.ts` 与 `side.ts` 展示所选商品名与主图，处理换图、失效和规格切换，标题和图片不进入商品保存或提交。
- 补充 AirPods 名称和配件识别，按[型号资料规则](algorithm_log.md)为符合条件的美版 AirPods Pro 3 显示 Apple 披露值、范围和报告链接，不改变评分。同步隐私说明和规格。
- 通过 `pnpm typecheck`、`pnpm test`（62 项）、`pnpm build`（独立网站目录）、标准及预览扩展构建、安装包校验和[隔离 Chrome 验收](docs/acceptance/2026-12-25-product-preview.md)。未修改 D1 或 Worker 接口，未部署或发布。

## 2026-12-25 · 修复 · 统一 EcoPick 单叶图标

- 扩展升至 0.3.3。按商品页小窗的单叶造型更新 `public/favicon.svg`，在 `src/web/style.css` 复用，并导出 `extension/icons/` 下四种透明 PNG，替换 Chrome、侧栏和已保存商品页的旧图标。保留悬浮按钮样式和交互。
- 通过 `pnpm typecheck`、`pnpm test`（62 项）、`pnpm build`（独立网站目录）、预览扩展构建及 ZIP 校验。在隔离 Chrome 中检查了扩展管理页、侧栏、已保存商品页、官网页头和图标尺寸。未部署或发布。

## 2026-12-25 · 功能 · Pico 品牌角色与扩展外观切换

- 扩展 0.3.4 在小窗和侧栏加入 Balanced、Nature、Pico 三种本机外观，默认混合版。新增山林、叶片、收藏反馈、卡通版报告指标切换与减少动态效果适配。保留单叶入口和原有评分、证据规则。
- `extension/src/pico-art.ts` 定义 12 种表情动作，通过 `scripts/pico-assets.ts` 导出[角色图集与使用说明](docs/brand/pico/README.md)。按现有 A–E 档展示，跨档和暂定结果用思考表情，未评分不显示低分表情。更新规格和品类文档。
- 通过 `pnpm typecheck`、`pnpm test`（64 项）、`pnpm build`（独立网站目录）、预览扩展构建、两份 ZIP 和 12 张透明 PNG 校验。隔离 Chrome 模拟商品页验证了 85 类商品、五档表情、外观切换与刷新保留、报告切换和其他购物插件共存。未在真实 Amazon 页面验证，未部署或发布。

## 2026-12-25 · 功能 · 扩展电子产品识别与单项试算

- 扩展 0.3.5 新增智能手表、电子阅读器、数码相机、台式电脑、游戏机、投影仪和回音壁，同步品类清单、保存字段、OpenAPI 和官网指引。
- 在 `src/worker/domain.ts` 新增电子产品单项规则 1.0.0，记录于 [algorithm_log.md](algorithm_log.md)。`src/shared/electronics.ts` 和 `extension/src/electronic-view.ts` 为 20 类电子产品提供有条件的本机试算、型号和系列来源、冲突提示及待机或空载用电量调节。
- 类型检查、73 项测试、独立目录构建、预览扩展构建和 ZIP 校验通过。隔离 Chrome 回放见[验收记录](docs/acceptance/2026-12-25-electronics.md)。Worker 共享逻辑仅做本地测试，未修改 D1，未连接真实 Amazon，未部署或发布。

## 2026-12-25 · 功能 · 电子产品侧栏指标图表

- 扩展 0.3.6 在 `extension/src/device-charts.ts` 和 `extension/src/side.css` 增加电池维护与循环寿命横条、随每日小时数变化的待机和空载年用电图，以及独立的 iFixit 十分制刻度。沿用已有数据和分值，小窗保留紧凑摘要。
- 调整有线耳机维护提示，更新规格与品类清单。补充窄屏、变体冲突、键盘滑块、零功耗、超出比较基准等回放检查。
- 通过 `pnpm typecheck`、`pnpm test`（73 项）、`pnpm build`（独立目录）、预览扩展构建、ZIP 校验和隔离 Chrome 92 类模拟回放。见[图表验收记录](docs/acceptance/2026-12-25-electronics.md)。未连接真实 Amazon 或部署。

## 2026-12-25 · 功能 · 小叶子未读分析红点

- 扩展 0.3.7 在 `extension/src/panel.ts` 和 `panel-style.ts` 为有分析或匹配依据的当前规格显示红点和读屏提示。未支持、无结果、仅商家声明或规格冲突时保留纯叶入口。
- 小窗或侧栏查看结果后清除提醒，按当前页面 ASIN 在内存中记忆已读状态。保留点击打开、悬停拖动和原评分规则。同步更新规格和品类文档。
- 通过 `pnpm typecheck`、`pnpm test`（73 项）、`pnpm build`（独立目录）、预览扩展构建、ZIP 校验和[隔离 Chrome 模拟回放](docs/acceptance/2026-12-25-leaf-notice.md)。未在真实 Amazon 验证，未发布。

## 2026-12-28 · 功能 · Pico 商品小窗和详情侧栏改版

- 扩展升至 0.3.8。在 `extension/src/panel.ts`、`panel-style.ts`、`pico-style.ts` 等文件整合商品主图、Pico 与本地草地和夕阳插画，加入圆角报告切换、View details 按钮和圆形书签。默认采用 Pico，保留已选外观。
- 调整可维修性和侧栏用电图的排版，更新使用指南、规格和浏览器测试。评分和证据规则不变。
- 通过 `pnpm typecheck`、`pnpm test`（73 项）、`pnpm build`（独立网站输出目录）、`pnpm build:extension:preview`、ZIP 校验和[隔离 Chrome 验收](docs/acceptance/2026-12-28-pico.md)。未在真实 Amazon 和 Honey 环境验证，未部署或发布。

## 2026-12-28 · 重构 · 统一扩展控件与评分说明排版

- 在 `extension/src/controls.ts` 统一侧栏、小窗与已保存商品页的链接、开关和选择器。刷新与书签移至侧栏顶部，云端审核操作集中展示，评分说明、证据和设置改用整行加减控件。版本升至 0.3.9。
- 更新用电滑杆和 `extension/src/score-block.ts`，在展开区按原规则显示各档分界及当前等级。同步指南与浏览器测试，未改动评分规则或提交授权逻辑。
- 通过 `pnpm typecheck`、`pnpm test`（73 项）、`pnpm build`（独立网站输出目录）、`pnpm build:extension:preview`、ZIP 校验和[隔离 Chrome 复测](docs/acceptance/2026-12-28-pico.md)。未在真实 Amazon 或 Honey 环境验证，未部署或发布。

## 2026-12-28 · 修复 · 恢复 Amazon 商品主图与心率耳机识别

- 在 `extension/src/product-preview.ts`、`content.ts` 和 `side.ts` 支持选中图库、延迟加载和同图缩略图回退。小窗与侧栏同步更新，切换 ASIN 时排除上一款的同图缩放版本。扩展升至 0.3.10。
- 在 `extension/src/categories.ts` 区分心率监测、显示器和独立耳钩，补充 Powerbeats Pro 2 用例及商品图规格。评分规则和扩展权限不变。
- 通过 `pnpm typecheck`、`pnpm test`（74 项）、`pnpm build`（独立网站输出目录）、预览扩展构建、ZIP 校验及[隔离 Chrome 92 类回归](docs/acceptance/2026-12-28-product-images.md)。Amazon 公开请求返回 503，用户随后确认商品图已显示。未发布。

## 2026-12-28 · 功能 · 电子产品五维评分、证据覆盖率与雷达图

- 扩展 0.4.0 在 `src/worker/domain.ts` 新增五维规则 1.0.0，通过 `src/shared/device-profile.ts` 汇总可用证据和区间。扩充美版 iPhone 16 系列配置匹配，保留原单项，更新[算法记录](algorithm_log.md)和产品规格。
- 小窗标明覆盖率或单项状态。侧栏 `extension/src/profile-view.ts` 支持用鼠标和键盘选择维度查看权重、依据、来源和缺项。五项齐备才汇总，切换规格时撤下不适用的结果。
- 通过 `pnpm typecheck`、`pnpm test`（78 项）、独立目录 `pnpm build`、预览扩展构建和 ZIP 校验。见 [33 个配置与隔离 Chrome 回放](docs/acceptance/2026-12-28-device-profile.md)。Worker 共享逻辑仅做本地测试，未改 D1，未在真实 Amazon 验证，未部署或发布。

## 2026-12-28 · 功能 · 接入 Pinaic 商品分析与开发预览自动收集

- 扩展 0.5.0-alpha.1 在侧栏为未命中的商品提供手动 AI 分析。预览版可在本次会话开启自动分析与待审提交，切换商品撤销旧请求。保留现有评分与证据规则。
- 新增 `src/worker/ai.ts`、`migrations/0005_ai_guidance.sql` 和审核建议视图，限制供应商输入、调用频次和缓存期限。更新 OpenAPI、规格及隐私说明。
- `pnpm dev` 与 `pnpm dev:ai` 支持从根目录 `.env` 读取密钥并保留原有本地绑定。通过类型检查、81 项测试、独立目录构建、双版本 ZIP 和[本地 Wrangler D1 与隔离 Chrome 验收](docs/acceptance/2026-12-28-ai.md)。供应商响应使用模拟数据，未实测真实模型或发布到 staging、生产环境。

## 2026-12-28 · 修复 · 统一本地 .env 配置并打通 Pinaic 真实请求

- `pnpm dev` 和 `pnpm dev:ai` 仅指定根目录 `.env`。本地目录脚本共用 `scripts/load-env.ts` 中的管理密钥读取逻辑，保留旧脚本变量兼容。更新配置示例和 README。
- `src/worker/ai.ts` 改用手动重定向模式，拒绝 3xx 并限制失败日志内容。新增重定向回归测试。
- 通过 `pnpm typecheck`、`pnpm test`（82 项）、独立目录构建与[本地 Wrangler、D1 和 Chrome 真实联调](docs/acceptance/2026-12-28-ai.md)。staging 和 production 仅读取 Secret 名称，未发布或改动远端 D1。

## 2026-12-28 · 功能 · 自动补充厂商报告与限制 AI 调用成本

- 先提交已验收的 0.5.0-alpha.1。新增 `src/worker/reports.ts`、`migrations/0006_report_index.sql`，批量同步公开报告、匹配待审商品并保留审核快照。新规则记录于 `algorithm_log.md`，既有评分不变。
- 扩展 0.5.0-alpha.2 在自动模式优先查来源，额度不足时继续收集。Worker 分别约束每日总调用与自动调用，按相同模型输入复用缓存。审核页显示用量并单独确认资料发布。
- 类型检查、86 项测试、双版本构建与 ZIP 校验通过。见[本地 Wrangler、D1、公开数据与 Chrome 验收](docs/acceptance/2026-12-28-reports.md)。未部署 staging 或 production。

## 2026-12-28 · 功能 · 默认自动分析与每个扩展安装每日 30 次额度

- 扩展 0.5.0-alpha.3 普通版与预览版均在侧栏默认自动分析，设置持久化，关闭后可手动调用。审核提交独立授权。更新隐私说明、接口与规格。
- `migrations/0007_ai_install_usage.sql` 和 Worker 以每日随机安装标识合并计算自动及手动额度。保留 IP 短期限流、缓存复用和已有资料跳过，审核页区分全站用量与单安装限额。
- 通过类型检查、86 项测试、双版本构建、ZIP 校验和[本地 D1 与隔离 Chrome 验收](docs/acceptance/2026-12-28-ai-quota.md)。未部署 staging 或 production。

## 2026-12-28 · 功能 · 统一网站和 Chrome 扩展的高清叶子图标

- 以悬浮小按钮为蓝本，在 `src/shared/brand.ts` 定义叶片轮廓与镂空叶脉，`scripts/brand-icons.ts` 用已锁定版本的 sharp 生成多尺寸 PNG、SVG、ICO 和触屏图标。
- 侧栏、已保存页、商品弹窗、官网和审核页使用同一形状。扩展 0.5.0-alpha.4 配置多种像素密度的原生图标，深色控件使用浅绿叶，保留拖拽、悬停和未读提示。
- 通过类型检查、86 项测试、各端构建、图标与 ZIP 校验、[三种像素密度和 92 类 Chrome 回放](docs/acceptance/2026-12-28-brand-icons.md)。仅本地构建，未部署。

## 2026-12-28 · 修复 · 侧栏说明 AI 跳过原因并为查看详情添加右移动效

- 在 `extension/src/side.ts`、`ai-view.ts` 和侧栏页面将 AI 入口放到评分前。未审核的商品命中来源或已有综合估分时保留手动确认，已审核、冲突或查询失败时说明原因。设置标出本地预览环境，更新 README 与规格。
- 弹窗的 View details 使用文字右侧箭头，悬停、点击和侧栏进入时向右移动。保留同步打开请求、失败提示和减少动态效果设置。
- 类型检查、86 项测试、独立目录构建及两种扩展构建通过。隔离 Chrome 验证双版本 AI 流程及 92 类商品回放。本地 Wrangler 8791 用合成 AirPods 样本确认审核未命中、自动分析命中来源跳过，未新增付费调用。生成结果使用模拟响应，未部署。

## 2026-12-28 · 功能 · 官网改为中英文侧边栏指南

- 首页和 `/extension` 共用 `src/web/ExtensionGuide.tsx`，沿用衬线斜体标题，结合 Pico 原画、草地插画和侧栏控件介绍操作、AI 分析、云端审核与隐私。指南不发起商品查询、AI 请求或用量统计。
- `src/web/ElectronicsGuide.tsx` 复用现有五维规则和机型资料，支持切换完整和缺项示例、查看雷达图、权重、区间与来源。未修改评分规则。
- 原查询工具仅在本地 review 构建的 `127.0.0.1:8791/check` 保留。同步 README 和规格，保留审核入口及隐私直达链接。
- 通过 `pnpm typecheck`、`pnpm test`（86 项）、独立目录 `pnpm build` 和 `pnpm build:preview`。隔离 Chrome 使用本地构建验证两种语言、五种屏宽、示例切换与各入口，未部署。

## 2026-12-28 · 功能 · 官网折叠动效、导航图标与 CarbonTrack 署名

- 在 `src/web/ExtensionGuide.tsx` 和 `extension-guide.css` 为官网说明项添加双向滑动，支持中途反向、键盘操作和系统减少动态效果偏好。语言切换和返回顶部改用圆形图标按钮。
- 官网页脚标志旁和扩展 `extension/side.html` 底部增加 Powered by CarbonTrack。侧栏署名随内容滚动，不遮挡设置。
- 通过 `pnpm typecheck`、`pnpm test`（86 项）、独立目录 `pnpm build`、网站和扩展预览构建。隔离 Chrome 验证桌面与窄屏动画中间帧、快速切换、键盘与减少动态效果、双语导航、返回顶部和侧栏布局。未部署。

## 2026-12-28 · 修复 · 官网语言选择和上下滚动按钮

- 在 `src/web/ExtensionGuide.tsx` 将地球按钮改为中英文选择菜单，勾选当前语言，保留路径、其他查询参数和章节锚点。支持 Escape、点外部和焦点移出收起。
- 在 `src/web/extension-guide.css` 将悬停下划线限定到导航链接，首屏下滑按钮不再出现下划线。返回顶部图标改为单独上箭头。
- 通过 `pnpm typecheck`、`pnpm test`（86 项）、独立目录 `pnpm build` 和 `pnpm build:preview`。隔离 Chrome 验证桌面和窄屏上的按钮悬停与按下、滚动、语言选择和键盘操作。未部署。

## 2026-12-28 · 修复 · 识别 Keychron 磁轴键盘并恢复侧栏 AI 分析入口

- 在 `extension/src/categories.ts` 补充定制、霍尔效应和布局等键盘标题用词，排除键盘配件、键鼠套装与乐器。在 `discovery.ts` 为缺少型号编号和 Model 的键盘读取 Model Name，保留变体与身份冲突检查。
- `extension/src/content.ts` 在无法匹配品类时说明 AI 分析不可用。增加截图商品的 Chrome 自动分析回放，检查请求仅含允许的结构化字段且不提交审核。
- 类型检查、87 项单元测试、独立目录构建、双版本扩展构建及隔离 Chrome 两版本 AI 回放、92 类商品回归通过。本地 Wrangler 8791 已启动，截图 ASIN 查询未命中审核库。AI 回复使用模拟数据，未调用付费模型或部署云端。

## 2026-12-29 · 功能 · Amazon 分类补充、通用 AI 分析和品类审核

- 扩展 0.5.0-alpha.5 读取 Amazon 最末级分类。侧栏核对选中 ASIN 后，为分类或身份资料不足的商品提供通用分析，单次请求同时生成暂定品类和购买建议。保留独立的正式评分，匹配公开证据时允许手动解读。
- Worker 在现有额度和七天缓存中处理受限的短标题和分类。迁移 0008 新增独立的品类审核表，经用户确认或开启自动提交后才加入。审核决定不发布商品、证据或评分。同步中英文指南、README、规格和 OpenAPI。
- 通过类型检查、89 项测试、网站与扩展双版本构建、OpenAPI 引用检查、隔离 Chrome 双版本 AI 测试、92 类回归及模拟审核页面操作。仅在本地 Wrangler 8791 应用 0008 并检查输入拦截。使用模拟模型响应，未新增付费调用，未部署 staging 或生产环境。

## 2026-12-29 · 修复 · 连续显示证据覆盖率并优化五维雷达图

- 侧栏和中英文官网示例改用连续的加权覆盖率条，侧栏的计算说明列出当前商品已覆盖权重的算式和缺失项。保留已有权重、证据判定和评分规则。
- 在 `src/shared/radar.ts` 和 `radar.css` 共用五角图几何与样式。缺项时按轴展示独立色块，实测零分落在中心，缺失项不补点。完整数据保留范围轮廓，侧栏可通过点击或键盘切换来源。
- 类型检查、89 项测试、标准与预览构建及隔离 Chrome 92 类商品回归通过。核对 AirPods Pro 3 的 65% 实际填充宽度、零分与缺项、窄侧栏和中英文官网 75% 与 100% 示例。未部署。

## 2026-12-31 · 功能 · 0.5.0-beta.1 厂商报告搜证、审核看板与共享额度

- 新增 `src/worker/research.ts`、`budget.ts` 和迁移 0009。经告知后提交的商品可按型号查找厂商报告，人工逐条确认后复用。全站请求与后台搜证分设上限，搜证默认关闭。新增独立候选规则记录，保留原评分和覆盖率。
- `src/web/Review.tsx` 增加队列统计、索引、额度和报告筛选。同步扩展提交提示、共享限额提示、中英文说明、配置示例、规格和 OpenAPI。
- 本地类型检查、94 项测试、标准与预览构建、隔离 Chrome 和 Wrangler 验收通过。按授权完成两次真实 Pinaic 请求，见[验收记录](docs/acceptance/2026-12-31-beta.md)。
- staging 和 production 的 D1 均已迁移并复核至 0009。未部署 Worker、发布扩展或修改远端密钥。staging 缺少审核密钥。

## 2026-12-31 · 配置 · 保存 staging 审核密钥到待发布版本

- 按用户指定，使用本地生产审核密钥为 Cloudflare 的 ecopick-staging 新版本设置 REVIEW_API_KEY。未改动生产配置，未将密钥值写入仓库。
- 已核对待发布版本的密钥名称，原版本仍承接全部流量。未部署，未验证线上登录。本次仅调整云端配置，未重跑代码测试。

## 2026-12-31 · 配置 · 每个环境的每日 AI 共享上限提高至 120 次

- 更新本地、staging 和 production 的 Wrangler 配置、Worker 默认值、环境变量示例及文档。每次安装每天仍限 30 次，后台搜证额度仍为 0。
- 本地类型检查、94 项测试及网站与扩展构建通过。模拟已用 119 次时的两个并发请求，仅一个成功，看板计数为 120/120。未调用真实模型，未部署 Worker。

## 2026-12-31 · 修复 · Pico 分析动效与重复请求自动等待

- 扩展侧栏在 AI 分析和等待期间显示 Pico、思考点和滑动指示条，兼容 Nature 外观与系统减少动态效果设置。切换商品或关闭自动分析时取消相应等待。
- Worker 新增只读分析状态接口。遇到 409 busy 后，扩展自动查询已有任务并展示结果，等待最长 46 秒。等待不触发模型调用或占用 AI 额度。同步规格与 OpenAPI。
- 本地类型检查、95 项测试、网站与扩展构建、OpenAPI 引用核对和普通版及预览版隔离 Chrome 测试通过。Worker 使用内存 SQLite 和模拟响应验证，未调用真实模型，未部署。

## 2026-12-31 · 文档 · 润色官网中英文文案并同步扩展 beta 功能

- 更新 `index.html`、`src/web/ExtensionGuide.tsx` 的标题、首屏、操作指南与隐私说明，说明 Pico 通用建议、等待已有分析、每日额度、品类审核和厂商报告搜索。
- `src/web/ElectronicsGuide.tsx` 按当前示例解释五项评分、证据覆盖率、缺项和区间，沿用现有机型资料和评分规则。
- 通过 `pnpm typecheck`、`pnpm test`（95 项）、独立目录 `pnpm build` 和 `pnpm build:preview`。隔离 Chrome 验证中英文五种屏宽、语言和机型切换、展开说明与隐私直达链接。未调用真实模型，未部署。

## 2026-12-31 · 文档 · 调整官网英文首屏标题和介绍

- 在 `src/web/ExtensionGuide.tsx` 更新英文标题和介绍，用原有绿色斜体突出「the planet」，让「in mind.」在窄屏上保持同一行。中文文案保持不变。
- 通过 `pnpm typecheck`、`pnpm test`（95 项）、独立目录 `pnpm build` 和 `pnpm build:preview`。隔离 Chrome 检查了中英文在 320–1440 像素间的 10 种屏宽、语言切换与隐私直达链接。未部署。

## 2026-12-31 · 文档 · 统一官网中英文首屏的购物车主题

- 在 `src/web/ExtensionGuide.tsx` 将中英文标题改为「把环保放进购物车。」和「Make your cart a little greener.」，介绍聚焦商品环保评分和商家说法的依据。
- 调整 `src/web/extension-guide.css` 的标题字号和中文介绍换行，避免手机上拆开「购物车」或「环保评分」。
- 通过 `pnpm typecheck`、`pnpm test`（95 项）、独立目录 `pnpm build` 和 `pnpm build:preview`。隔离 Chrome 验证了 10 种屏宽的中英文首屏、语言切换和隐私直达链接。未部署。

## 2026-12-31 · 修复 · 按商品规格显示翻新 iPhone 的五维参考图

- 在 `src/shared/electronics.ts` 和扩展商品预览中区分在售商品与美版新机。翻新或缺少型号的 iPhone 16 系列在版本、容量明确且没有可用结果时单列新机参考图。切换容量更新图表，冲突或不支持时撤下，不改商品评分、证据覆盖率或 AI 资格。
- 移除独立演示入口、弹窗与默认样本。`extension/src/profile-view.ts` 只依据当前商品匹配结果展示参考图，已有一项五维数据时也直接展示雷达图。修复窄栏分数换行，更新 `docs/spec.md`。
- 隔离 Chrome 加载正式扩展，匿名读取 Amazon B0DHJ2ZNKR 的公开 HTML，确认 256 GB 翻新机自动展示同规格美版新机的五维参考图。测试屏蔽了页面脚本、外部资源和云端请求，未调用付费模型，未部署。
- 通过 `pnpm typecheck`、`node --import tsx --test tests/*.test.ts`（96 项，含 13 种 iPhone 16 配置）、独立目录 `pnpm build`、正式与预览扩展构建及 Chrome 92 类商品回归。模拟页面验证了 280 像素窄栏、来源切换、容量变化和无效容量撤图。
