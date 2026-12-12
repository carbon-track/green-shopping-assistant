# EcoPick

EcoPick rates the materials and sales packaging of U.S. Letter copy paper sold on Amazon.com. The [website](https://ecopick.carbontrackapp.com) and a desktop Chrome extension use the same Worker API and reviewed D1 catalog.

## Local development

Use Node.js 24 and pnpm 11. In PowerShell:

```powershell
pnpm install --frozen-lockfile
pnpm build
if (-not (Test-Path .dev.vars)) { Copy-Item .dev.vars.example .dev.vars }
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
pnpm exec wrangler d1 migrations apply DB --local
pnpm dev
```

In another terminal, run `pnpm exec tsx scripts/seed-demo.ts http://localhost:8787`. Open the local site and use a demo example to see a scored item and an alternative. The demo catalog and quotes are synthetic. Run `pnpm typecheck` and `pnpm test` before publishing.

Two git-ignored files hold settings. `.dev.vars` (from [.dev.vars.example](.dev.vars.example)) sets the local Worker's `ADMIN_API_KEY` and can override the `wrangler.jsonc` flags. `.env` (from [.env.example](.env.example)) holds the operator keys the scripts in `scripts/` use for local, staging and production imports, plus an optional Cloudflare API token for Wrangler. The scripts load `.env` themselves, and shell variables take precedence. Each deployed Worker's `ADMIN_API_KEY` is a Worker secret, so a new production key is generated once, set with `pnpm exec wrangler secret put ADMIN_API_KEY --env production`, and written to `ECOPICK_PRODUCTION_ADMIN_API_KEY` in `.env`.

The website build goes to `dist/web`. The unpacked Manifest V3 extension goes to `dist/extension`. Load that directory from `chrome://extensions` for development. The standard extension build targets the production API.

### Check a real product locally without quotes

After building the site and setting up `.dev.vars`, start a separate local database for the reviewed paper sample. The production flag exercises the formal rules on your machine. All data stays in the local preview.

```sh
pnpm exec wrangler d1 migrations apply DB --local --persist-to .wrangler/paper-preview
pnpm exec wrangler dev --local --ip 127.0.0.1 --port 8791 --persist-to .wrangler/paper-preview --var APP_ENV:production --var ENABLE_OFFICIAL_OFFERS:false
```

In another terminal, run `pnpm exec tsx scripts/import-real-catalog.ts http://127.0.0.1:8791 --approved`. This replaces the preview catalog. Open [the local checker](http://127.0.0.1:8791/) and paste `https://www.amazon.com/dp/B00154Z0L4`, `amazon.com/dp/B00154Z0L4` or `B00154Z0L4`. While the November 2026 evidence is valid, all three should return Boise ASPEN 30 (C, 27–37) with two A alternatives and no prices. The sample requires a new review when its evidence expires.

### Review product identities locally

Run `pnpm dev:review` and open [Catalog review](http://127.0.0.1:8792/). This builds the review UI, applies local D1 migrations and starts a separate Worker. It needs no admin key. Use it on a trusted machine only. Reviewer names are entered manually and there is no account authentication.

Search the [30 research samples](docs/acceptance/amazon-us-letter-catalog.json) by Amazon.com URL, ASIN, model, name or barcode. The two [provisional carton UPCs](docs/acceptance/2026-12-12-data-sources.md) are search aids. All identities start pending. Compare the exact US variant and pack with the source before verifying. Record evidence and website or extension permissions separately.

Each save adds a revision in `.wrangler/review`. History shows the latest 50 revisions per ASIN. The public site, extension and catalog import scripts do not read this database. A saved permission records a reviewer's assessment only. Publishing still requires the separate release process below.

### Compare ENERGY STAR air cleaners locally

With `pnpm dev:review` running, open [Air cleaners](http://127.0.0.1:8792/#air). Opening this view fetches the [official v3.0 dataset](https://data.energystar.gov/Active-Specifications/ENERGY-STAR-Certified-Room-Air-Cleaners-V3-0/gaa3-swy6) when the local snapshot is missing or at least 24 hours old. **Sync ENERGY STAR** refreshes it on demand. There is no scheduled background job. Only the latest complete snapshot is retained in the review database. A failed refresh leaves the previous data available.

Search US records by brand, model, official ID or barcode. Enter an exact room size in square feet and select up to two models. The energy difference appears for equal rated room size and smoke CADR. Annual consumption assumes 16 active hours per day. Air cleaner records have no EcoPick grade or publishing permission.

### Match Amazon air cleaners in the local preview

Open [Match an Amazon product](http://127.0.0.1:8792/#air/B0BN2LZ9JH). A link identifies the ASIN only. The matcher looks up [three research observations](docs/acceptance/2026-12-12-air-matching.md) and locally saved leads. For another ASIN, paste just the single unit's item details with labeled ASIN, Brand, Model Number and UPC rows or enter the identifiers. The parser runs locally. **Save as pending** stores only the ASIN, brand, model, barcode, version and timestamp. Save before switching listings. No Amazon page is fetched.

To test both categories on the website, run `pnpm dev:review`, open Air cleaners and let it sync. With the paper preview database initialized as above, run the following in a separate terminal instead of the standard 8791 command.

```sh
pnpm build:preview
pnpm exec wrangler dev --local --ip 127.0.0.1 --port 8791 --assets dist/preview --persist-to .wrangler/paper-preview --var APP_ENV:production --var ENABLE_OFFICIAL_OFFERS:false
```

Paste `https://www.amazon.com/dp/B0BN2LZ9JH` into [the local checker](http://127.0.0.1:8791/). For unrecognized IDs only, this build sends the ASIN to the local review service. A candidate requires a snapshot fetched within 24 hours and a unique matching brand, exact model and valid barcode. Refresh the Air cleaners view to renew the snapshot. The regular site and extension builds do not query the review service.

### Preview automatic matching in Chrome

Run `pnpm dev:review`, open [Air cleaners](http://127.0.0.1:8792/#air) to sync ENERGY STAR, then run `pnpm build:extension:preview` in a second terminal. Try the [local extension replay](http://127.0.0.1:8792/extension-check/) without installing anything. It uses simulated product details and a test message transport. **Hold details** lets you change variants before the new specifications arrive.

For a live check, load `dist/extension-preview` as an unpacked extension in a Chrome development profile. Keep the standard extension disabled in that profile to avoid duplicate panels. Open an Amazon.com air cleaner product page and select the EcoPick button below the title. The preview reads labeled product details for the selected ASIN. It requires brand, exact model and a valid barcode pointing to one US record. It will withhold metrics on incomplete or ambiguous pages. Refresh the local snapshot after 24 hours and retry. See [replay results and live checks](docs/acceptance/2026-12-12-extension-air.md).

The preview requests HTTP access to the loopback host `127.0.0.1`. Its background script fetches the same ENERGY STAR snapshot from port 8792 for each air cleaner query. The product identifiers stay inside the extension and no observations are saved. Paper lookups use the local site on port 8791 with extension lookup enabled. Preview usage counts are disabled. The ordinary `dist/extension` build retains the production permissions and paper API.

## Catalog and release

- [P0 specification](docs/spec.md) documents the data contract, research approval, and release gates. The request and response schemas are in [openapi.json](openapi.json).
- The scoring rule, its sources and worked examples are in [algorithm_log.md](algorithm_log.md).
- `pnpm exec tsx scripts/export-real-catalog.ts` writes the reviewed real-product batch to `dist/catalog/real-catalog.json`. Without flags it is a staging draft under rule 0.1.0. Add `--approved` for the production batch under rule 1.0.0, and pass `--expected-generation` when the target already has a catalog.
- `pnpm exec tsx scripts/import-real-catalog.ts <origin> [--approved] [--exclude ASIN] [--dry-run]` imports that batch and then checks that every listing returns a rating. It reads the current generation itself and accepts only a local origin, the `ecopick-staging` workers.dev origin or the production domain. Set `ECOPICK_STAGING_ADMIN_API_KEY` or `ECOPICK_PRODUCTION_ADMIN_API_KEY` in `.env` or the shell first. Production accepts only `--approved`.
- The catalog importer publishes a full reviewed generation. It needs the current generation from `GET /api/v1/health`, a dedicated bearer secret, and provenance and authorization for each published product, evidence item, quote and link. Send quote updates as a new catalog generation. Keep approvals and original source records with the reviewed data.
- For staging, apply D1 migrations with `pnpm exec wrangler d1 migrations apply DB --remote --env staging`. Deploy with `pnpm deploy:staging` and set the staging-only `ADMIN_API_KEY` Worker secret. The staging UI labels synthetic data. To seed it, set `ECOPICK_STAGING_ADMIN_API_KEY` in `.env` or the shell and run `pnpm exec tsx scripts/seed-demo.ts --staging <staging-workers.dev-url>`. When behind an HTTP proxy, run the seeder with Node's `--use-env-proxy` option on a version that supports it.
- The production website uses the Custom Domain and a separate D1 database. Before publishing catalog data, confirm the research review, data permissions and acceptance results. Configure a production-only `ADMIN_API_KEY` and attach the approved generation through the authenticated importer. Enable official offers and the extension with separate release decisions. See [the spec](docs/spec.md#发布).
