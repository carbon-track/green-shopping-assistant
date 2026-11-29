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

## Catalog and release

- [P0 specification](docs/spec.md) documents the data contract, research approval, and release gates. The request and response schemas are in [openapi.json](openapi.json).
- The scoring rule, its sources and worked examples are in [algorithm_log.md](algorithm_log.md).
- `pnpm exec tsx scripts/export-real-catalog.ts` writes the reviewed real-product batch to `dist/catalog/real-catalog.json`. Without flags it is a staging draft under rule 0.1.0. Add `--approved` for the production batch under rule 1.0.0, and pass `--expected-generation` when the target already has a catalog.
- `pnpm exec tsx scripts/import-real-catalog.ts <origin> [--approved] [--exclude ASIN] [--dry-run]` imports that batch and then checks that every listing returns a rating. It reads the current generation itself and accepts only a local origin, the `ecopick-staging` workers.dev origin or the production domain. Set `ECOPICK_STAGING_ADMIN_API_KEY` or `ECOPICK_PRODUCTION_ADMIN_API_KEY` in `.env` or the shell first. Production accepts only `--approved`.
- The catalog importer publishes a full reviewed generation. It needs the current generation from `GET /api/v1/health`, a dedicated bearer secret, and provenance and authorization for each published product, evidence item, quote and link. Send quote updates as a new catalog generation. Keep approvals and original source records with the reviewed data.
- For staging, apply D1 migrations with `pnpm exec wrangler d1 migrations apply DB --remote --env staging`. Deploy with `pnpm deploy:staging` and set the staging-only `ADMIN_API_KEY` Worker secret. The staging UI labels synthetic data. To seed it, set `ECOPICK_STAGING_ADMIN_API_KEY` in `.env` or the shell and run `pnpm exec tsx scripts/seed-demo.ts --staging <staging-workers.dev-url>`. When behind an HTTP proxy, run the seeder with Node's `--use-env-proxy` option on a version that supports it.
- The production website uses the Custom Domain and a separate D1 database. Before publishing catalog data, confirm the research review, data permissions and acceptance results. Configure a production-only `ADMIN_API_KEY` and attach the approved generation through the authenticated importer. Enable official offers and the extension with separate release decisions. See [the spec](docs/spec.md#发布).
