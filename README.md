# EcoPick

EcoPick shows environmental evidence for the selected Amazon.com product in a desktop Chrome side panel. The [website](https://ecopick.carbontrackapp.com) explains the extension, five-factor electronics estimates, AI guidance and privacy. Its examples run locally without product, AI or telemetry requests.

## Local development

Use Node.js 24 and pnpm 11. In PowerShell:

```powershell
pnpm install --frozen-lockfile
pnpm build
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
pnpm exec wrangler d1 migrations apply DB --local
pnpm dev
```

Open the local site to preview the guide. No catalog is required. For synthetic products and quotes, start the [local checker](#check-a-real-product-locally-without-quotes) without the production flag and run `pnpm exec tsx scripts/seed-demo.ts http://127.0.0.1:8791` in place of the real sample import. Run `pnpm typecheck` and `pnpm test` before publishing.

Use the git-ignored root `.env` for local development and operator scripts. See [.env.example](.env.example). Set `ADMIN_API_KEY` for the local Worker and local imports. Each remote Worker keeps its own `ADMIN_API_KEY` secret. The deployment scripts use `ECOPICK_STAGING_ADMIN_API_KEY` and `ECOPICK_PRODUCTION_ADMIN_API_KEY` for the corresponding target only. Keep these separate from local keys. Existing script operators can still set `ECOPICK_LOCAL_ADMIN_API_KEY` to override the local script key. Shell settings take precedence.

The website build goes to `dist/web`. The unpacked Manifest V3 extension goes to `dist/extension`. Load that directory from `chrome://extensions` for development. The standard extension build targets the production API.

### AI shopping guidance · 0.5.0-beta.1

Add one line to the existing root `.env` (see [.env.example](.env.example)). Use a local test key for Pinaic. Keep it out of Chrome, `VITE_*`, source code and Wrangler vars.

```dotenv
PINAIC_API_KEY=replace_with_your_key
```

Run `pnpm dev:ai` and load or reload `dist/extension-preview` at `chrome://extensions`. The command builds the preview, applies migrations to the local D1 database in `.wrangler/cloud-review` and starts the Worker at `http://127.0.0.1:8791`. Restart after editing secrets. Both builds start with **Settings → Auto-analyze with AI** on. The side panel waits two seconds after an eligible lookup miss and reconfirms the selected product. Turning it off persists across panel sessions and leaves the manual button available. Automatic submission is independent, starts off and requires separate confirmation. Use **Auto-submit new products** for collection and a separate `REVIEW_API_KEY` for the [local pending queue](http://127.0.0.1:8791/review).

On Amazon.com, refresh the product tab after reloading the extension, then open the leaf and choose **View details →**. Check for **Local preview** in the AI settings to confirm the panel uses port 8791. The `/review` page displays existing submissions and cached suggestions. Opening it does not start an analysis. If a source or estimate is available for an unreviewed product, choose **Analyze with AI** to request a one-off explanation. An exact reviewed match with public evidence also allows manual guidance. Conflicting details and failed lookups block analysis.

Both `pnpm dev` and `pnpm dev:ai` explicitly load only `.env` as their settings file. To migrate older setups, copy local bindings from `.dev.vars` to `.env` once without overwriting existing values. The old file is ignored by these commands. The local `secrets.required` list filters operator credentials out of Worker bindings. Wrangler can warn about missing review or ENERGY STAR secrets even when AI is usable. Without a Pinaic key the AI route returns 503 and ordinary checks continue.

The Worker calls `https://api.pinaic.com/v1/responses` over HTTPS using `gpt-6.1-terra`. Structured analysis sends category, brand, model and standardized specs to Pinaic. If the category or identifying details are missing, general analysis uses a short listing title (140 characters) and the last Amazon breadcrumb (64 characters) after checking the ASIN. The same call returns a tentative category and shopping guidance. Suggestions are unverified and cached for seven days. General entries are scoped to the ASIN. Neither route changes scores.

**Submit category for review** or separately enabled auto-submit checks the general input against the cache. The private **Category suggestions** queue keeps the product ID and model-proposed label, with timestamp and status. Accepting a suggestion does not publish any identity, source or rating. A [local smoke test](docs/acceptance/2026-12-28-ai.md) received structured output from Pinaic. Verify the deployed environment separately.

For Cloudflare, apply D1 migrations to the target database before deploying the Worker. In **Workers & Pages → ecopick-staging** or **ecopick → Settings → Variables and Secrets**, add a **Secret** named `PINAIC_API_KEY` separately in each target. The [Cloudflare secret commands](https://developers.cloudflare.com/workers/configuration/secrets/) below also deploy a Worker version. Run only the command for the intended environment.

```sh
pnpm exec wrangler secret put PINAIC_API_KEY --env staging
pnpm exec wrangler secret put PINAIC_API_KEY --env production
```

The normal extension uses the production Worker. Apply migrations through 0009 and deploy the updated Worker before rolling out the client. The remote configuration also limits AI requests by IP to 5 per minute. Extension origins and client tokens are not authentication. Set a provider spending limit before enabling a public endpoint.

### Low-cost report collection

Each installation gets 30 uncached attempts per UTC day by default, shared between manual and automatic requests. `AI_DAILY_LIMIT` now controls the per-installation limit, with 0 disabling AI. Remove overrides from older builds to use the new default. The earlier separate automatic cap is retired. Cached suggestions and skipped source matches do not spend a slot. Upstream failures do. Settings shows remaining calls after a response. The admin view reports totals across installations separately from the individual limit.

A Chrome profile stores a daily random UUID, with no hardware identifier. Reinstallation, clearing extension storage or using a different profile creates a separate allowance. D1 uses the token and UTC date, and scheduled cleanup removes prior dates. The token is never sent to Pinaic. The shared UTC limit `AI_GLOBAL_DAILY_LIMIT` defaults to 120 new provider requests per environment, including scheduled searches. Zero or invalid values block new requests but allow cache hits while guidance is enabled. This counts requests, not currency. Use provider billing controls for a monetary ceiling. To collect without model calls, turn off **Auto-analyze with AI** and enable **Auto-submit new products**.

In [local review](http://127.0.0.1:8791/review), use **Sync product reports** for the first snapshot and to refresh a local installation. The deployed scheduled handler checks for a refresh every 12 hours. A D1 reservation permits one data request per week after success, with a one-day delay after failure. This uses public data and no LLM. A search never sends product identifiers to the data source.

The separate report index is adapted from [Boavizta environmental footprint data](https://github.com/Boavizta/environmental-footprint-data) under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), with individual contents under [DbCL 1.0](https://opendatacommons.org/licenses/dbcl/1-0/). The index transformation in [reports.ts](src/worker/reports.ts) selects manufacturer sources for five categories. Match candidates by exact brand, model and category. Check the underlying report for configuration and market before separately accepting a reference. Identity approval alone publishes no report. No new data enters a score. See [local checks](docs/acceptance/2026-12-28-reports.md).

### Manufacturer discovery and review

Open `/review` with the environment's review key. Select a queue by count, or choose **AI reports** to see pending listings with manufacturer candidates. The dashboard distinguishes listings from unique models and separates automatic, manual and research calls. Index size is the last imported snapshot. Attached reports count saved verification snapshots, including ones that may have aged out of public display.

`AI_RESEARCH_DAILY_LIMIT=0` keeps discovery off. Only enable it after confirming the provider's search capability, price and budget. The existing twice-daily cron examines at most one eligible model per run and requests at most one search tool call. New clients disclose the purpose when submitting. Earlier records stay excluded unless resubmitted with permission. The search receives only category, brand and model. An exact existing manufacturer report takes precedence. A failed attempt uses one shared slot and one search slot. No search runs on page load or dashboard refresh.

The Pinaic Responses integration requires filtered web search and returned source URLs. No source, no candidate. Only check the publication box after verifying scope, units, date and model against the original report. A reviewer may verify identity alone. See [the beta checks](docs/acceptance/2026-12-31-beta.md).

### EcoPick leaf artwork

Edit the silhouette and palette in [brand.ts](src/shared/brand.ts). Run `pnpm icons` to regenerate the transparent web mark, extension icons, favicon and touch icon, then rebuild the website and extensions. Run `pnpm icons --check` to detect stale assets. Both browser targets copy the 224 px mark into their own package. The injected button uses its alpha channel to show the same leaf on different backgrounds.

### Discover products in Chrome

Share the side panel walkthrough in [English](https://ecopick.carbontrackapp.com/extension) or [简体中文](https://ecopick.carbontrackapp.com/extension?lang=zh). Both URLs show the same guide as the homepage. Switch between two phone examples to see how missing evidence affects coverage and scoring. See the [production checks](docs/acceptance/2026-12-19-production.md) for release scope.

Run `pnpm build:extension`, then load `dist/extension` as an unpacked extension at `chrome://extensions` (Developer mode). Reload existing Amazon.com tabs after installation. Click the toolbar icon on an English Amazon.com product page to open the native Chrome side panel. The leaf appears on Amazon.com product URLs even for unsupported categories. Click it or press Enter to see a compact product preview. Choose **View details** inside the preview to open the full panel. Hover to reveal a six-dot handle for vertical dragging. The handle also supports the up and down arrow keys. If the panel cannot connect, the preview stays open and lets you retry. Recognition reads the selected ASIN, title and labeled detail rows directly in the browser. It works without a catalog or API key.

When the selected ASIN matches the details, the extension can display the listing title and the main Amazon product image. Thumbnails may load from Amazon's image CDN without a referrer. Titles and image URLs are kept out of saves, exports and telemetry. Only general analysis and its category submission use a shortened title. The Apple AirPods Pro 3 US model MFHP4LL/A can show [Apple’s launch report](https://www.apple.com/environment/pdf/products/airpods/Apple_AirPods_Pro_3_PER_Sept2025.pdf). The model reference does not verify the seller or produce a headphone grade.

Across 20 electronics categories, the extension can estimate individual battery upkeep, cycle life, standby power or no-load power when the listing or a matching reference provides enough information. The side panel separates those estimates from manufacturer disclosures and third-party repair scores. See the [local checks and limitations](docs/acceptance/2026-12-25-electronics.md).

In 0.4.0, the electronics radar shows the evidence available for carbon, repair, lifespan, materials and energy. Select a factor to see its source or what is missing. Coverage is the sum of the supported factor weights. Only complete profiles show a weighted estimate. See the [profile checks](docs/acceptance/2026-12-28-device-profile.md) for supported configurations and limits.

See the [92 supported categories](docs/supported-categories.md) for individual fields, rating scope and limitations. These include household paper goods, cleaning products, personal care, plumbing fixtures, kitchen appliances, electronics, textiles, water equipment and pet supplies.

**Pending verification** marks a possible EPA record for the selected variant. From extension 0.3.1, an on-device index checks WaterSense by category, brand and model and Safer Choice by category and barcode. A listing does not have to mention the program. The preview and panel show the record, date and EPA link. Check the exact variant, formula and pack. A match alone cannot verify an ASIN or change the score. This lookup works without saving, submitting or contacting EPA. The panel's existing ASIN lookup for reviewed sources remains separate.

**Environmental claims** appears when a supported phrase is found in a title, selected product fields or the first 12 feature bullets. The popup shows up to three claims. Open the side panel to check all detected claims against available evidence. **Listing only** means no matching reviewed document was found here. **Insufficient evidence** indicates an unclear scope, conflicting figures or missing substantiation. **Verified** links to a matching source with a date. These statuses do not affect the grade. Detection is local and the claim text is never included in submissions.

Use **Save on this device** for a single listing. Choose the **Saved products** bookmark in the side panel header to search, filter, export the current selection as JSON, remove individual entries or enable automatic local saving. Auto-save starts off, excludes incognito and waits one second for stable details. Enabling it applies to open shopping tabs too. Turning it off retains previous entries.

Saving requires a matching details ASIN plus brand and either exact model or valid barcode, or complete paper specs. The extension stores one pending record per US ASIN in `chrome.storage.local`. It fills gaps, ignores repeats and leaves conflicting records unchanged. To correct a conflict, inspect the variant and remove the old entry before saving again. No page HTML, raw title, full URL, price or account fields are saved. The queue is local to this extension installation and separate from D1 and usage counts.

Listing values are unverified. Local [indicator estimates](algorithm_log.md) cover LED efficacy, post-consumer content in four tissue products and trash bags, and rated flow reduction in showerheads and bathroom sink faucets. Estimates stay out of catalog ratings, saved records and submissions. The standard side panel can also rate air cleaning efficiency for a reviewed identity with current ENERGY STAR PM2.5 CADR and IEF data. Only copy paper uses the rating API, which is currently disabled in the production configuration. The preview build also supports the local ENERGY STAR check below. A missing or ambiguous field stays unknown. The side panel can check a reviewed identity by ASIN. The separate submission flow below requires opt-in.

For the isolated browser check, make Playwright and Chromium available as described in the [test setup](docs/acceptance/2026-12-12-extension-air.md#复测), then run `node tests/extension-check/chromium.mjs --discovery`. This uses the standard build with simulated HTML and intercepted network calls. See [results](docs/acceptance/2026-12-19-discovery.md).

### Cloud review and native side panel

The toolbar opens the [Chrome Side Panel](https://developer.chrome.com/docs/extensions/reference/api/sidePanel). **Submit for cloud review** asks to share one structured listing. The separate automatic submission switch applies only to the current panel session. It checks the active product again after a one-second delay. Local saves and usage preferences do not authorize uploads. Older local entries can be submitted individually from **Saved products**. Removing a local entry does not withdraw a cloud submission.

For a local test, set a separate `REVIEW_API_KEY` in `.env` (see the example). Run:

```sh
pnpm build:preview
pnpm build:extension:preview
pnpm exec wrangler d1 migrations apply DB --local --persist-to .wrangler/cloud-review
pnpm dev --local --ip 127.0.0.1 --port 8791 --persist-to .wrangler/cloud-review --assets dist/preview
```

Load `dist/extension-preview` only. Open [the local review queue](http://127.0.0.1:8791/review) and enter the review key. This queue uses the main Worker and D1. The independent development app on port 8792 is optional for the existing air preview. A missing paper catalog does not prevent submission. The browser test `node tests/extension-check/chromium.mjs --cloud` uses a disposable local DB and the example review key on 8791. It creates synthetic review records, so give it a dedicated persistence path. See [acceptance notes](docs/acceptance/2026-12-19-cloud.md).

For the [production review queue](https://ecopick.carbontrackapp.com/review), the operator keeps the production review secret in `ECOPICK_PRODUCTION_REVIEW_API_KEY` in the git-ignored `.env`. Keep it out of shared links and extension builds.

The review UI stores its key in memory only. Check the US variant, barcode and evidence before verifying. Enter a reason to verify, reject or reopen. Approved identifiers and separately reviewed public claim sources become reusable. Private notes are excluded. Submission specs remain unverified and cannot write catalog grades. See [OpenAPI](openapi.json) for the public and authenticated endpoints. Duplicate pending observations fill missing fields, while mismatches and stale review decisions return 409.

For 0.3.0 apply `migrations/0003_claim_evidence.sql` before deploying the Worker. Under **Public claim evidence** on a pending product, reviewers may add up to five distinct public sources. Check the exact variant and claim, distinguish the product from its packaging, confirm reuse permissions and provide the source document URL. Certification claims require a certification record. A link alone cannot establish accuracy. Only an authenticated reviewer can add evidence. Reopen to withdraw or replace it. Public lookups omit sources after 90 days.

For each deployed environment, apply D1 migrations and set a distinct `REVIEW_API_KEY` Worker secret before enabling collection. The catalog import key has no review access. `ENABLE_SUBMISSIONS` gates submission and approved identity lookup independently of the paper rating switch. Staging and production configuration schedules ENERGY STAR refreshes every 12 hours. A reviewer can also sync one dataset. Optional Worker secret `ENERGY_STAR_APP_TOKEN` is sent only to Socrata as [X-App-Token](https://dev.socrata.com/docs/app-tokens). Failed refreshes leave the last snapshot intact. After 24 hours its candidates are suppressed. Source data availability and deployment require separate verification.

### Import EPA evidence for local review

Download the complete **CSV (ZIP)** from [WaterSense](https://lookforwatersense.epa.gov/products/) and the [Safer Choice / DfE JSON](https://data.epa.gov/efservice/t_safer_choice_and_design_for_the_environment/JSON) linked by [EPA Envirofacts](https://www.epa.gov/enviro/download-additional-envirofacts-datasets). Keep the inputs outside version control. This example uses the December 25 snapshot. Supply the actual Safer Choice download date in UTC on each refresh. WaterSense uses the date in the ZIP. Python 3 reads the four named CSV files with the standard library.

```sh
pnpm exec wrangler d1 migrations apply DB --local --persist-to .wrangler/epa-1225
node --import tsx scripts/import-epa.ts .wrangler/epa-1225/inputs/WaterSense-Products.zip .wrangler/epa-1225/inputs/SaferChoice.json 2026-12-25 .wrangler/epa-1225
pnpm build:preview
pnpm dev --local --ip 127.0.0.1 --port 8791 --persist-to .wrangler/epa-1225 --assets dist/preview
```

Open `dist/EcoPick-EPA.html` for offline search or `/review` on the local Worker for pending ASINs. Import writes all candidate buckets in one local D1 batch and checks the count. A refresh replaces old hints without changing submissions or approved evidence. Refresh both downloads before the older date reaches 30 days. No shopper data is sent to EPA. The local HTML is a dated reference and does not update itself.

Check the exact product and pack before selecting **Add checked source**. WaterSense links open a category search, so look up the full model there. Safer Choice links point to the product search record. Confirm scent, formula and size. Saving identity alone does not publish a candidate. See the [snapshot and acceptance report](docs/acceptance/2026-12-25-epa.md). Apply migration 0004 before using this Worker in any other environment. This script has no remote mode.

To refresh the shopper index, append `--extension` to the import command, then run `pnpm build:extension` and reload Chrome. This explicitly regenerates `extension/epa.json` from normalized public fields. It contains no Amazon or reviewer data. The extension reads it lazily and stops suggesting records at age 30 days (UTC). A server refresh does not update installed copies. Recheck distribution rights and source currency before a public release. See the [browser check](docs/acceptance/2026-12-25-epa-extension.md).

### Check a real product locally without quotes

The checker is available only at `http://127.0.0.1:8791/check` in the review build. After setting up `.env`, start a separate local database for the reviewed paper sample. The production flag exercises the formal rules on your machine. All data stays in the local preview.

```sh
pnpm build:preview
pnpm exec wrangler d1 migrations apply DB --local --persist-to .wrangler/paper-preview
pnpm dev --local --ip 127.0.0.1 --port 8791 --assets dist/preview --persist-to .wrangler/paper-preview --var APP_ENV:production --var ENABLE_OFFICIAL_OFFERS:false
```

In another terminal, run `pnpm exec tsx scripts/import-real-catalog.ts http://127.0.0.1:8791 --approved`. This replaces the preview catalog. Open [the local checker](http://127.0.0.1:8791/check) and paste `https://www.amazon.com/dp/B00154Z0L4`, `amazon.com/dp/B00154Z0L4` or `B00154Z0L4`. While the November 2026 evidence is valid, all three should return Boise ASPEN 30 (C, 27–37) with two A alternatives and no prices. The sample requires a new review when its evidence expires.

### Review product identities locally

Run `pnpm dev:review` and open [Catalog review](http://127.0.0.1:8792/). This builds the review UI, applies local D1 migrations and starts a separate Worker. It needs no admin key. Use it on a trusted machine only. Reviewer names are entered manually and there is no account authentication.

Search the [30 research samples](docs/acceptance/amazon-us-letter-catalog.json) by Amazon.com URL, ASIN, model, name or barcode. The two [provisional carton UPCs](docs/acceptance/2026-12-12-data-sources.md) are search aids. All identities start pending. Compare the exact US variant and pack with the source before verifying. Record evidence and website or extension permissions separately.

Each save adds a revision in `.wrangler/review`. History shows the latest 50 revisions per ASIN. The public site, extension and catalog import scripts do not read this database. A saved permission records a reviewer's assessment only. Publishing still requires the separate release process below.

### Compare ENERGY STAR air cleaners locally

With `pnpm dev:review` running, open [Air cleaners](http://127.0.0.1:8792/#air). Opening this view fetches the [official v3.0 dataset](https://data.energystar.gov/Active-Specifications/ENERGY-STAR-Certified-Room-Air-Cleaners-V3-0/gaa3-swy6) when the local snapshot is missing or at least 24 hours old. **Sync ENERGY STAR** refreshes it on demand. There is no scheduled background job. Only the latest complete snapshot is retained in the review database. A failed refresh leaves the previous data available.

Search US records by brand, model, official ID or barcode. Enter an exact room size in square feet and select up to two models. The energy difference appears for equal rated room size and smoke CADR. Annual consumption assumes 16 active hours per day. Air cleaner records have no EcoPick grade or publishing permission.

### Match Amazon air cleaners in the local preview

Open [Match an Amazon product](http://127.0.0.1:8792/#air/B0BN2LZ9JH). A link identifies the ASIN only. The matcher looks up [three research observations](docs/acceptance/2026-12-12-air-matching.md) and locally saved leads. For another ASIN, paste just the single unit's item details with labeled ASIN, Brand, Model Number and UPC rows or enter the identifiers. The parser runs locally. **Save as pending** stores only the ASIN, brand, model, barcode, version and timestamp. Save before switching listings. No Amazon page is fetched.

To test both categories in the local checker, run `pnpm dev:review`, open Air cleaners and let it sync. With the paper preview database initialized as above, run the following in a separate terminal instead of the standard 8791 command.

```sh
pnpm build:preview
pnpm dev --local --ip 127.0.0.1 --port 8791 --assets dist/preview --persist-to .wrangler/paper-preview --var APP_ENV:production --var ENABLE_OFFICIAL_OFFERS:false
```

Paste `https://www.amazon.com/dp/B0BN2LZ9JH` into [the local checker](http://127.0.0.1:8791/check). For unrecognized IDs only, this build sends the ASIN to the local review service. A candidate requires a snapshot fetched within 24 hours and a unique matching brand, exact model and valid barcode. Refresh the Air cleaners view to renew the snapshot. The regular site and extension builds do not query the review service.

### Preview automatic matching in Chrome

Run `pnpm dev:review`, open [Air cleaners](http://127.0.0.1:8792/#air) to sync ENERGY STAR, then run `pnpm build:extension:preview` in a second terminal. Try the [local extension replay](http://127.0.0.1:8792/extension-check/) without installing anything. It uses simulated product details and a test message transport. **Hold details** lets you change variants before the new specifications arrive.

For a live check, load `dist/extension-preview` as an unpacked extension in a Chrome development profile. Keep the standard extension disabled in that profile to avoid duplicate panels. Open an Amazon.com air cleaner product page and select the EcoPick button below the title. The preview reads labeled product details for the selected ASIN. It requires brand, exact model and a valid barcode pointing to one US record. It will withhold metrics on incomplete or ambiguous pages. Refresh the local snapshot after 24 hours and retry. See [replay results and live checks](docs/acceptance/2026-12-12-extension-air.md).

The preview requests HTTP access to the loopback host `127.0.0.1`. Its background script fetches the same ENERGY STAR snapshot from port 8792 for each air cleaner query. The snapshot fetch does not send product identifiers. Opt-in submission is independent. Paper lookups use the local site on port 8791 with extension lookup enabled. Preview usage counts are disabled. The ordinary `dist/extension` build retains the production permissions and paper API.

## Catalog and release

- [P0 specification](docs/spec.md) documents the data contract, research approval, and release gates. The request and response schemas are in [openapi.json](openapi.json).
- The scoring rule, its sources and worked examples are in [algorithm_log.md](algorithm_log.md).
- `pnpm exec tsx scripts/export-real-catalog.ts` writes the reviewed real-product batch to `dist/catalog/real-catalog.json`. Without flags it is a staging draft under rule 0.1.0. Add `--approved` for the production batch under rule 1.0.0, and pass `--expected-generation` when the target already has a catalog.
- `pnpm exec tsx scripts/import-real-catalog.ts <origin> [--approved] [--exclude ASIN] [--dry-run]` imports that batch and then checks that every listing returns a rating. It reads the current generation itself and accepts only a local origin, the `ecopick-staging` workers.dev origin or the production domain. Set `ECOPICK_STAGING_ADMIN_API_KEY` or `ECOPICK_PRODUCTION_ADMIN_API_KEY` in `.env` or the shell first. Production accepts only `--approved`.
- The catalog importer publishes a full reviewed generation. It needs the current generation from `GET /api/v1/health`, a dedicated bearer secret, and provenance and authorization for each published product, evidence item, quote and link. Send quote updates as a new catalog generation. Keep approvals and original source records with the reviewed data.
- For staging, apply D1 migrations with `pnpm exec wrangler d1 migrations apply DB --remote --env staging`. Deploy with `pnpm deploy:staging` and set the staging-only `ADMIN_API_KEY` Worker secret. The staging UI labels synthetic data. To seed it, set `ECOPICK_STAGING_ADMIN_API_KEY` in `.env` or the shell and run `pnpm exec tsx scripts/seed-demo.ts --staging <staging-workers.dev-url>`. When behind an HTTP proxy, run the seeder with Node's `--use-env-proxy` option on a version that supports it.
- The production website uses the Custom Domain and a separate D1 database. Before publishing catalog data, confirm the research review, data permissions and acceptance results. Configure a production-only `ADMIN_API_KEY` and attach the approved generation through the authenticated importer. Enable official offers and the extension with separate release decisions. See [the spec](docs/spec.md#发布).
