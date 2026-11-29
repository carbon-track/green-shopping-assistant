import './load-env';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { demoCatalog } from './demo-catalog';

const staging = process.argv[2] === '--staging';
const endpoint = staging ? process.argv[3] : (process.argv[2] ?? 'http://localhost:8787/');
if (!endpoint) throw new Error('Supply the ecopick-staging workers.dev URL.');
const base = new URL(endpoint);
const permitted = staging
  ? base.protocol === 'https:' && !base.port && /^ecopick-staging\.[a-z0-9-]+\.workers\.dev$/.test(base.hostname)
  : base.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname);
if (!permitted || base.username || base.password) throw new Error('Specify a local HTTP URL or the explicit ecopick-staging workers.dev URL.');

let key = process.env.ECOPICK_STAGING_ADMIN_API_KEY;
if (!staging) {
  const devVars = await readFile(fileURLToPath(import.meta.resolve('../.dev.vars')), 'utf8').catch(() => '');
  key = process.env.ECOPICK_LOCAL_ADMIN_API_KEY ?? devVars.match(/^ADMIN_API_KEY\s*=\s*([^\r\n]+)$/m)?.[1]?.trim().replace(/^(['"])(.*)\1$/, '$2');
}
if (!key) throw new Error(staging ? 'Set ECOPICK_STAGING_ADMIN_API_KEY in .env or this shell.' : 'Set ECOPICK_LOCAL_ADMIN_API_KEY or configure ADMIN_API_KEY in .dev.vars.');

const readiness = await fetch(new URL('/api/v1/health', base), { redirect: 'error' });
if (!readiness.ok) throw new Error(`Health check failed (${readiness.status}). Check the Worker and D1 migration.`);
const { generation, mode, catalogSource } = await readiness.json() as {
  generation: string | null; mode: string; catalogSource: string | null;
};
if (mode !== 'staging' || (generation && catalogSource !== 'synthetic')) {
  throw new Error('The demo seeder requires a staging-mode Worker with an empty or synthetic catalog.');
}

const serverTime = Date.parse(readiness.headers.get('date') ?? '');
const observedAt = staging
  ? Math.min(Date.now(), Number.isFinite(serverTime) ? serverTime : Date.now()) - 60_000
  : Date.now();
const response = await fetch(new URL('/api/v1/admin/catalog/import', base), {
  method: 'POST', redirect: 'error',
  headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
  body: JSON.stringify(demoCatalog(observedAt, generation)),
});
if (!response.ok) throw new Error(`Demo import failed (${response.status}): ${await response.text()}`);
console.log('Synthetic EcoPick sample catalog is ready at', base.origin);
