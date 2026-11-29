// Import the reviewed real-product batch into a local, staging or production Worker, then check every listing.
//   pnpm exec tsx scripts/import-real-catalog.ts <origin> [--approved] [--exclude ASIN]... [--dry-run]
import './load-env';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import type { AnalysisResponse } from '../src/shared/contracts';
import { parseCatalogImport } from '../src/worker/validation';
import { realCatalog } from './real-catalog';

const PRODUCTION_HOST = 'ecopick.carbontrackapp.com';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    approved: { type: 'boolean', default: false },
    exclude: { type: 'string', multiple: true, default: [] },
    'dry-run': { type: 'boolean', default: false },
  },
});

const base = new URL(positionals[0] ?? 'http://localhost:8787/');
if (base.username || base.password || base.pathname !== '/') throw new Error('Pass only the Worker origin.');
const local = base.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname);
const staging = base.protocol === 'https:' && !base.port && /^ecopick-staging\.[a-z0-9-]+\.workers\.dev$/.test(base.hostname);
const production = base.protocol === 'https:' && !base.port && base.hostname === PRODUCTION_HOST;
if (!local && !staging && !production) {
  throw new Error(`Use a local HTTP origin, the ecopick-staging workers.dev origin or https://${PRODUCTION_HOST}.`);
}
if (production && !values.approved) throw new Error('Production accepts only the --approved batch under rule 1.0.0.');

async function adminKey(): Promise<string> {
  if (staging) return required('ECOPICK_STAGING_ADMIN_API_KEY');
  if (production) return required('ECOPICK_PRODUCTION_ADMIN_API_KEY');
  const devVars = await readFile(fileURLToPath(import.meta.resolve('../.dev.vars')), 'utf8').catch(() => '');
  const key = process.env.ECOPICK_LOCAL_ADMIN_API_KEY
    ?? devVars.match(/^ADMIN_API_KEY\s*=\s*([^\r\n]+)$/m)?.[1]?.trim().replace(/^(['"])(.*)\1$/, '$2');
  if (!key) throw new Error('Set ECOPICK_LOCAL_ADMIN_API_KEY or configure ADMIN_API_KEY in .dev.vars.');
  return key;
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name} in .env or this shell.`);
  return value;
}

const healthResponse = await fetch(new URL('/api/v1/health', base), { redirect: 'error' });
if (!healthResponse.ok) throw new Error(`Health check failed (${healthResponse.status}).`);
const health = await healthResponse.json() as { mode: string; generation: string | null; catalogSource: string | null };
if ((staging && health.mode !== 'staging') || (production && health.mode !== 'production')) {
  throw new Error(`The target reports mode "${health.mode}".`);
}
if (health.catalogSource === 'approved' && !values.approved) {
  throw new Error('The target already serves an approved catalog. Pass --approved to replace it.');
}

const catalog = realCatalog({ approved: values.approved, expectedGeneration: health.generation, exclude: values.exclude });
parseCatalogImport(catalog, Date.now());
console.log(`${base.origin}: ${health.catalogSource ?? 'empty'} catalog ${health.generation ?? '(none)'}`);
console.log(`Batch: ${catalog.listings.length} listings, ${catalog.source}, rule ${catalog.profile.version}`);
if (values['dry-run']) process.exit(0);

const imported = await fetch(new URL('/api/v1/admin/catalog/import', base), {
  method: 'POST',
  redirect: 'error',
  headers: { Authorization: `Bearer ${await adminKey()}`, 'Content-Type': 'application/json' },
  body: JSON.stringify(catalog),
});
if (!imported.ok) throw new Error(`Import failed (${imported.status}): ${await imported.text()}`);
const { state, generation } = await imported.json() as { state: string; generation: string };
console.log(`Import ${state}: ${generation}`);

let failures = 0;
for (const listing of catalog.listings) {
  const response = await fetch(new URL('/api/v1/analyses', base), {
    method: 'POST',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ marketplace: 'amazon-us', asin: listing.asin, surface: 'web' }),
  });
  const result = response.ok ? await response.json() as AnalysisResponse : null;
  const rating = result?.rating;
  if (!rating) failures++;
  console.log(`- ${listing.asin} ${rating ? `${rating.grade} ${rating.score.min}–${rating.score.max}` : `not rated (${result?.state ?? response.status})`} ${listing.title}`);
}
if (failures) throw new Error(`${failures} listings did not return a rating.`);
