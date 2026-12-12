import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseAmazonLookup } from '../src/shared/amazon';
import { demoCatalog } from '../scripts/demo-catalog';
import { ratedProducts, realCatalog } from '../scripts/real-catalog';
import type { AnalysisResponse, ExamplesResponse } from '../src/shared/contracts';
import type { CatalogImport } from '../src/worker/repository';
import worker from '../src/worker/index';

// Exercise the migration and persistence SQL with SQLite while running the real Worker router.
class TestD1 {
  readonly sqlite = new DatabaseSync(':memory:');

  constructor() {
    this.sqlite.exec('PRAGMA foreign_keys = ON');
    this.sqlite.exec(readFileSync(fileURLToPath(import.meta.resolve('../migrations/0001_catalog.sql')), 'utf8'));
  }

  prepare(sql: string, inputs: SQLInputValue[] = []) {
    const statement = this.sqlite.prepare(sql);
    return {
      bind: (...values: SQLInputValue[]) => this.prepare(sql, values),
      first: async (column?: string) => {
        const row = statement.get(...inputs);
        return row ? (column ? row[column] : row) : null;
      },
      all: async () => ({ results: statement.all(...inputs) }),
      run: async () => ({ meta: { changes: statement.run(...inputs).changes } }),
    };
  }

  async batch(statements: ReturnType<TestD1['prepare']>[]) {
    this.sqlite.exec('BEGIN IMMEDIATE');
    try {
      // run() performs its SQLite statement synchronously before returning its resolved promise.
      const response = Promise.all(statements.map((statement) => statement.run()));
      const results = await response;
      this.sqlite.exec('COMMIT');
      return results;
    } catch (cause) {
      this.sqlite.exec('ROLLBACK');
      throw cause;
    }
  }
}

type Env = Parameters<typeof worker.fetch>[1];
const key = 'local-test-catalog-key';
const api = (name: string) => `https://ecopick.example/api/v1/${name}`;
const demoAsin = 'ZZPAPER101';
const post = (name: string, value: unknown, token?: string) => new Request(api(name), {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  body: JSON.stringify(value),
});

function approvedCatalog(now: number): CatalogImport {
  const input = demoCatalog(now);
  return {
    ...input,
    source: 'approved',
    profile: { ...input.profile, provisional: false, version: '1.0.0' },
    listings: input.listings.map((item) => ({
      ...item,
      productIdentity: { brand: 'Testing brand', mpn: item.asin },
      fiber: item.fiber && { ...item.fiber, review: { reviewer: 'test-reviewer', scope: 'mpn', scopeId: item.asin } },
      packaging: item.packaging && { ...item.packaging, review: { reviewer: 'test-reviewer', scope: 'asin', scopeId: item.asin } },
      offer: item.offer && { ...item.offer, review: {
        source: 'Test-only quotation', sourceUrl: 'https://quotes.example.org/sample',
        buyBox: true, oneTime: true, fulfillment: 'fulfilled-by-amazon',
      } },
    })),
  };
}

function environment(overrides: Partial<Env> = {}) {
  const database = new TestD1();
  const env: Env = { DB: database as unknown as D1Database, APP_ENV: 'staging', ADMIN_API_KEY: key, ...overrides };
  return { env, database, fetch: (request: Request) => worker.fetch(request, env) };
}

test('catalog publication, ordered examples, rating and independent recommendation rollback', async () => {
  const { fetch, env, database } = environment({ ENABLE_EXTENSION_LOOKUP: true });
  const input = demoCatalog(Date.now());
  const request = { marketplace: 'amazon-us', asin: demoAsin, surface: 'web' };
  assert.equal((await fetch(post('analyses', request))).status, 503);
  assert.equal((await fetch(post('admin/catalog/import', input))).status, 401);

  const imported = await fetch(post('admin/catalog/import', input, key));
  assert.equal(imported.status, 201);
  const { generation } = await imported.json() as { generation: string };
  assert.match(generation, /^[a-f0-9]{64}$/);
  assert.equal((await fetch(post('admin/catalog/import', input, key))).status, 200);

  const health = await fetch(new Request(api('health')));
  assert.deepEqual(await health.json(), { status: 'ok', mode: 'staging', catalogReady: true, generation, catalogSource: 'synthetic' });
  const examples = await fetch(new Request(api('examples')));
  assert.deepEqual(await examples.json(), {
    examples: input.examples,
    methodology: {
      version: input.profile.version,
      fiberWeight: input.profile.fiberWeight,
      packagingWeight: input.profile.packagingWeight,
      thresholds: input.profile.thresholds,
    },
  });

  const rated = await fetch(post('analyses', request));
  assert.equal(rated.headers.get('Cache-Control'), 'no-store');
  const result = await rated.json() as AnalysisResponse;
  assert.equal(result.state, 'rated');
  assert.equal(result.ratingVersion, input.profile.version);
  assert.deepEqual(result.rating?.score, { min: 24, max: 44 });
  assert.deepEqual(result.recommendations.map(r => r.product.asin), ['ZZPAPER103', 'ZZPAPER102']);
  assert.equal(result.recommendations[0]?.product.productUrl, null);

  env.ENABLE_RECOMMENDATIONS = 'false';
  const rollback = await (await fetch(post('analyses', request))).json() as AnalysisResponse;
  assert.equal(rollback.product?.price?.totalCents, 800);
  assert.deepEqual(rollback.recommendations, []);
  assert.equal(database.sqlite.prepare('SELECT count(*) AS value FROM catalog_generation').get()?.value, 1);
});

test('production requires an approved rule and fresh qualified evidence, with separate commercial and extension switches', async () => {
  const { fetch, env } = environment({ APP_ENV: 'production' });
  const data = demoCatalog(Date.now());
  const approved = approvedCatalog(Date.now());
  assert.equal((await fetch(post('admin/catalog/import', data, key))).status, 422);
  assert.equal((await fetch(post('admin/catalog/import', { ...approved, profile: data.profile }, key))).status, 422);
  const stale = approvedCatalog(Date.now() - 91 * 86400_000);
  assert.equal((await fetch(post('admin/catalog/import', stale, key))).status, 422);
  assert.equal((await fetch(post('admin/catalog/import', { ...data, source: 'approved' }, key))).status, 400);

  assert.equal((await fetch(post('admin/catalog/import', approved, key))).status, 201);
  const web = { marketplace: 'amazon-us', asin: demoAsin, surface: 'web' };
  const rated = await (await fetch(post('analyses', web))).json() as AnalysisResponse;
  assert.equal(rated.state, 'rated');
  assert.equal(rated.product?.price, null);
  assert.deepEqual(rated.recommendations.map(r => r.product.asin), ['ZZPAPER103', 'ZZPAPER102']);
  for (const candidate of rated.recommendations) {
    assert.equal(candidate.product.price, null);
    assert.equal(candidate.premiumPer500Cents, null);
    assert.equal(candidate.highPremium, false);
  }

  const extension = { ...web, surface: 'extension' };
  assert.equal((await fetch(post('analyses', extension))).status, 403);
  env.ENABLE_EXTENSION_LOOKUP = true;
  env.ENABLE_OFFICIAL_OFFERS = true;
  const commercial = await (await fetch(post('analyses', extension))).json() as AnalysisResponse;
  assert.equal(commercial.product?.price?.totalCents, 800);
  assert.deepEqual(commercial.recommendations.map(r => r.product.asin), rated.recommendations.map(r => r.product.asin));
  assert.doesNotMatch(JSON.stringify(commercial), /test-reviewer|https:\/\/quotes\.example\.org/);
});

test('approved imports validate evidence scopes, offer qualification, and stable product aliases', async () => {
  const { fetch, database } = environment();
  const input = approvedCatalog(Date.now());
  const [baseline, alternative, ...rest] = input.listings;
  const wrongScope = { ...baseline, fiber: { ...baseline.fiber!, review: { ...baseline.fiber!.review!, scopeId: alternative.asin } } };
  assert.equal((await fetch(post('admin/catalog/import', { ...input, listings: [wrongScope, alternative, ...rest] }, key))).status, 400);

  const subscribeOffer = { ...baseline, offer: { ...baseline.offer!, review: { ...baseline.offer!.review!, oneTime: false } } };
  assert.equal((await fetch(post('admin/catalog/import', { ...input, listings: [subscribeOffer, alternative, ...rest] }, key))).status, 400);

  const first = { ...baseline, productIdentity: { ...baseline.productIdentity!, upc: '123456789012' } };
  const second = { ...alternative, productIdentity: { ...alternative.productIdentity!, upc: '123456789012' } };
  assert.equal((await fetch(post('admin/catalog/import', { ...input, listings: [first, second, ...rest] }, key))).status, 400);
  assert.equal((await fetch(post('admin/catalog/import', input, key))).status, 201);
  assert.equal(database.sqlite.prepare('SELECT product_id FROM catalog_listing WHERE asin = ?').get(baseline.asin)?.product_id,
    'ecopick:product:testing%20brand:mpn:zzpaper101');
});

test('conflicting samples are rejected and new generations preserve published rule definitions', async () => {
  const { fetch, database } = environment();
  const data = demoCatalog(Date.now());
  const conflicting = { ...data, listings: data.listings.map((listing) => ({ ...listing, standardProductId: 'same-model' })) };
  assert.equal((await fetch(post('admin/catalog/import', conflicting, key))).status, 400);

  const first = await fetch(post('admin/catalog/import', data, key));
  const { generation } = await first.json() as { generation: string };
  assert.equal((await fetch(post('admin/catalog/import', { ...data, examples: [] }, key))).status, 409);
  const changedRule = { ...data, expectedGeneration: generation, profile: { ...data.profile, name: 'Unexpected rule change' } };
  const conflict = await fetch(post('admin/catalog/import', changedRule, key));
  assert.equal(conflict.status, 409);
  assert.equal(database.sqlite.prepare('SELECT count(*) AS value FROM catalog_generation').get()?.value, 1);

  const next = await fetch(post('admin/catalog/import', { ...data, expectedGeneration: generation, examples: [] }, key));
  assert.equal(next.status, 201);
  assert.equal(database.sqlite.prepare('SELECT count(*) AS value FROM catalog_generation').get()?.value, 2);
  assert.deepEqual(await (await fetch(new Request(api('examples')))).json(), {
    examples: [],
    methodology: {
      version: data.profile.version,
      fiberWeight: data.profile.fiberWeight,
      packagingWeight: data.profile.packagingWeight,
      thresholds: data.profile.thresholds,
    },
  });
});

test('telemetry aggregates allowed events and rejects identifying fields', async () => {
  const { fetch, database } = environment();
  const input = { surface: 'web', event: 'pilot-session' };
  assert.equal((await fetch(post('telemetry', { ...input, asin: demoAsin }))).status, 400);
  assert.equal((await fetch(post('telemetry', input))).status, 204);
  assert.equal((await fetch(post('telemetry', input))).status, 204);
  assert.deepEqual({ ...database.sqlite.prepare('SELECT surface, event, count FROM telemetry_daily').get() }, { ...input, count: 2 });
});

test('analysis request validates expected media type, caps size and disallows raw URLs or browser-supplied web hints', async () => {
  const { fetch } = environment();
  const input = { marketplace: 'amazon-us', asin: demoAsin, surface: 'web' };
  assert.equal((await fetch(post('analyses', { ...input, url: 'https://www.amazon.com/dp/ZZPAPER101' }))).status, 400);
  assert.equal((await fetch(post('analyses', { ...input, hints: { category: 'copy-paper' } }))).status, 400);
  assert.equal((await fetch(post('analyses', 'a'.repeat(4096)))).status, 413);
  assert.equal((await fetch(new Request(api('analyses'), { method: 'POST', body: '{}' }))).status, 415);
  assert.equal((await fetch(new Request(api('analyses')))).status, 405);
});

test('the reviewed real catalog publishes to production under rule 1.0.0 with the documented grades', async (t) => {
  // Evidence was reviewed on 2026-11-26 and stays valid for 90 days.
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-27T12:00:00.000Z') });
  const { fetch } = environment({ APP_ENV: 'production', ENABLE_EXTENSION_LOOKUP: true });
  assert.equal((await fetch(post('admin/catalog/import', realCatalog(), key))).status, 422);
  assert.equal((await fetch(post('admin/catalog/import', realCatalog({ approved: true }), key))).status, 201);

  const expected: Record<string, [string, number, number]> = {
    B000J05ETS: ['E', 0, 10],
    B00154Z0L4: ['C', 27, 37],
    B009R5JB0E: ['C', 27, 37],
    B079DH1YGT: ['C', 27, 37],
    B00U0377LW: ['C', 27, 27],
    B008HTG4AQ: ['C', 27, 37],
    B000GLU6AW: ['A', 90, 100],
    B009ZMP31K: ['A', 90, 100],
  };
  assert.deepEqual(ratedProducts().map(({ asin }) => asin).sort(), Object.keys(expected).sort());
  for (const [asin, [grade, min, max]] of Object.entries(expected)) {
    const result = await (await fetch(post('analyses', { marketplace: 'amazon-us', asin, surface: 'web' }))).json() as AnalysisResponse;
    assert.equal(result.state, 'rated', asin);
    assert.equal(result.rating?.grade, grade, asin);
    assert.deepEqual(result.rating?.score, { min, max }, asin);
    assert.equal(result.rating?.provisional, false);
    assert.equal(result.product?.price, null);
    assert.equal(result.recommendations.length, grade === 'A' ? 0 : grade === 'C' ? 2 : 3);
    for (const candidate of result.recommendations) {
      assert.equal(candidate.product.price, null);
      assert.equal(candidate.product.productUrl, null);
      assert.equal(candidate.premiumPer500Cents, null);
    }
  }
  const pasted = parseAmazonLookup('https://www.amazon.com/Boise/dp/B00154Z0L4?ref=example');
  assert.ok(pasted.ok);
  const request = { marketplace: pasted.marketplace, asin: pasted.asin };
  const web = await (await fetch(post('analyses', { ...request, surface: 'web' }))).json() as AnalysisResponse;
  const extension = await (await fetch(post('analyses', { ...request, surface: 'extension' }))).json();
  assert.deepEqual(web, extension);
  assert.deepEqual(web.recommendations.map(r => [r.product.asin, r.comparison]), [
    ['B000GLU6AW', 'higher'], ['B009ZMP31K', 'higher'],
  ]);
  const examples = await (await fetch(new Request(api('examples')))).json() as ExamplesResponse;
  assert.deepEqual(examples.methodology, { version: '1.0.0', fiberWeight: 0.9, packagingWeight: 0.1, thresholds: { A: 90, B: 45, C: 27, D: 11 } });
  assert.equal(examples.examples.length, 3);
});
