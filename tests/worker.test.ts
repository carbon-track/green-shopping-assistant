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
import { buildIndex, syncEnergy } from '../src/worker/energy';
import { buildCandidates, saveCandidates } from '../scripts/epa-index';
import { recentSnapshot } from '../src/shared/epa';
import { findCandidate } from '../src/worker/candidates';
import worker from '../src/worker/index';

// Exercise the migration and persistence SQL with SQLite while running the real Worker router.
class TestD1 {
  readonly sqlite = new DatabaseSync(':memory:');

  constructor() {
    this.sqlite.exec('PRAGMA foreign_keys = ON');
    this.sqlite.exec(readFileSync(fileURLToPath(import.meta.resolve('../migrations/0005_ai_guidance.sql')), 'utf8'));
    this.sqlite.exec(readFileSync(fileURLToPath(import.meta.resolve('../migrations/0002_submissions.sql')), 'utf8'));
    this.sqlite.exec(readFileSync(fileURLToPath(import.meta.resolve('../migrations/0003_claim_evidence.sql')), 'utf8'));
    this.sqlite.exec(readFileSync(fileURLToPath(import.meta.resolve('../migrations/0004_evidence_candidates.sql')), 'utf8'));
    this.sqlite.exec(readFileSync(fileURLToPath(import.meta.resolve('../migrations/0001_catalog.sql')), 'utf8'));
    this.sqlite.exec(readFileSync(fileURLToPath(import.meta.resolve('../migrations/0006_report_index.sql')), 'utf8'));
    this.sqlite.exec(readFileSync(fileURLToPath(import.meta.resolve('../migrations/0007_ai_install_usage.sql')), 'utf8'));
    this.sqlite.exec(readFileSync(fileURLToPath(import.meta.resolve('../migrations/0008_category_suggestions.sql')), 'utf8'));
    this.sqlite.exec(readFileSync(fileURLToPath(import.meta.resolve('../migrations/0009_report_research.sql')), 'utf8'));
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

const observation = {asin:'ZZCLEAN001',category:'air-cleaner',brand:'BLUEAIR',model:'3332111100',barcode:'689122023021',specs:{watts:40}};
const reviewer = 'test-only-review';
const reviewEnv = {ENABLE_SUBMISSIONS:true, REVIEW_API_KEY:reviewer};
function listQueue(token = reviewer, status = 'pending') {
  return new Request(api('admin/submissions?status='+status),{headers:{Authorization:'Bearer '+token}});
}

test('submission queue enforces separate access, closed inputs and submission gates',async()=>{
  const {fetch,env} = environment(reviewEnv);
  assert.equal((await fetch(listQueue(key))).status,401);
  assert.equal((await fetch(post('admin/energy',{category:'washer'},key))).status,401);
  assert.equal((await fetch(post('admin/catalog/import',{},reviewer))).status,401);
  for (const value of [{status:'verified'}, {url:'https://example.com'}, {grade:'A'}, {model:'http://example.org'},
    {specs:{watts:-5}}, {specs:{sheetCount:100}}, {barcode:'111'}, {category:'other'}]) {
    assert.equal((await fetch(post('submissions',{...observation,...value}))).status,400);
  }
  env.ENABLE_SUBMISSIONS=false;
  assert.equal((await fetch(post('submissions',observation))).status,403);
  env.ENABLE_SUBMISSIONS=true;
  env.API_RATE_LIMITER={limit:async()=>({success:false})};
  assert.equal((await fetch(post('submissions',observation))).status,429);
  assert.deepEqual(await (await fetch(listQueue())).json(),{items:[],next:null});
});

test('concurrent pending submissions enrich once, lock decisions and never become grades',async()=>{
  const {fetch} = environment(reviewEnv);
  const submit = (fields = {}) => fetch(post('submissions',{...observation,...fields}));
  const lookup = async () => (await fetch(post('matches',{asin:observation.asin}))).json() as Promise<any>;
  const decide = (revision:number,status:string) => fetch(post('admin/submissions',{asin:observation.asin,status,revision,note:'Checked listing'},reviewer));
  const results = await Promise.all([submit({barcode:''}),submit(),submit()]);
  assert.ok(results.every(r => r.ok));
  assert.equal((await submit({model:'another'})).status,409);
  assert.equal((await lookup()).match,null);
  const {items} = await (await fetch(listQueue())).json() as any;
  assert.equal(items.length,1);
  assert.deepEqual(items[0].product,observation);
  const v = items[0].revision;
  await submit({specs:{area:400}});
  assert.equal((await decide(v,'verified')).status,409);
  assert.equal((await decide(v+1,'verified')).status,200);
  assert.equal((await submit({specs:{annual:150}})).status,200);
  const reviewed = await (await fetch(listQueue(reviewer,'verified'))).json() as any;
  assert.deepEqual(reviewed.items[0].product.specs,{watts:40,area:400});
  const match = (await lookup()).match;
  assert.equal(match.model,observation.model);
  for (const name of ['note','specs','rating','grade']) assert.ok(!(name in match));
  assert.equal((await decide(v+2,'rejected')).status,200);
  assert.equal((await lookup()).match,null);
  assert.equal((await (await submit()).json() as any).state,'rejected');
  assert.equal((await decide(v+3,'pending')).status,200);
  assert.equal((await (await submit()).json() as any).state,'pending');
});

test('ENERGY STAR lookup requires a fresh complete and unique US identity across the four datasets',async()=>{
  const row = {pd_id:'1234567',brand_name:observation.brand,model_number:observation.model,upc:observation.barcode,
    markets:'United States',annual_energy_use_kwh_yr:'193',display_type:'Computer Monitor'};
  for (const category of ['monitor','refrigerator','washer','air-cleaner'] as const) {
    assert.equal(buildIndex([row],category)['00689122023021'].id,row.pd_id);
    assert.throws(()=>buildIndex([row,{...row,pd_id:'7654321',markets:'Canada'}],category));
    assert.throws(()=>buildIndex([{...row,model_number:'ABC#'}],category));
  }
  const monitor = buildIndex([{...row,display_type:'Monitor',monitorAnnual115V:'44.2'}],'monitor');
  assert.deepEqual(monitor['00689122023021'].metrics,['44.2 kWh/year at 115 V']);
  assert.throws(()=>buildIndex([{...row,display_type:'Signage Display'}],'monitor'));
  const {env,fetch,database} = environment(reviewEnv);
  const source:typeof globalThis.fetch = async (url, init) => {
    assert.equal(init?.redirect,'manual');
    assert.ok(!String(url).includes(row.upc) && !String(url).includes(row.brand_name));
    return Response.json(String(url).includes('/api/views/') ? {id:'gaa3-swy6',rowsUpdatedAt:1700000000,
      columns:[{fieldName:'pd_id',cachedContents:{count:'2'}}]} : String(url).includes('count(*)') ? [{total:'1'}] : [row]);
  };
  await syncEnergy(env.DB,'air-cleaner',source);
  await assert.rejects(syncEnergy(env.DB,'air-cleaner',async (url,init) => String(url).includes('count(*)')
    ? Response.json([{total:'2'}]) : source(url,init)), /Received 1 of 2 records/);
  await assert.rejects(syncEnergy(env.DB,'air-cleaner',async()=>new Response('private response',{status:403})),
    {message:'ENERGY STAR metadata returned HTTP 403.'});
  await assert.rejects(syncEnergy(env.DB,'air-cleaner',async()=>Response.redirect('https://example.org/')),
    /returned HTTP 302/);
  const receipt = async () => (await fetch(post('submissions',observation))).json() as Promise<any>;
  assert.deepEqual((await receipt()).energy.metrics,['193 kWh/year']);
  database.sqlite.exec('UPDATE energy_bucket SET fetched=0');
  assert.equal((await receipt()).energy,null);
});

test('every category passes the Worker allowlist, without admitting scores or cross-category fields', async () => {
  const {fetch} = environment(reviewEnv);
  const samples = JSON.parse(readFileSync(fileURLToPath(import.meta.resolve('./category-cases.json')),'utf8'));
  for (const [index,[category,,,,key,value]] of samples.entries()) {
    const specs = category === 'copy-paper' ? {sheetCount:500,brightness:92,weightLb:20} : {[key]:value};
    const item = {...observation,asin:'ZZCASE'+String(index).padStart(4,'0'),category,specs};
    assert.equal((await fetch(post('submissions',item))).status,200,category);
    assert.equal((await fetch(post('submissions',{...item,specs:{...specs,score:99}}))).status,400);
  }
  for (const [category,specs] of [['shampoo',{pcr:50}],['trash-bag',{pcr:101}],['paper-towel',{pcr:-1}],
    ['toothpaste',{flow:1.2}],['dishwasher',{settings:1.5}],['showerhead',{flow:0}],['air-cleaner',{ief:8.4}]]) {
    assert.equal((await fetch(post('submissions',{...observation,category,specs}))).status,400);
  }
  assert.equal((await fetch(post('submissions',{...observation,category:'trash-bag',specs:{pcr:0}}))).status,200);
});

test('reviewed purifier efficiency inputs come only from a unique current official record',async()=>{
  const {env,fetch,database} = environment(reviewEnv);
  const row = {pd_id:'4079328',brand_name:observation.brand,model_number:observation.model,upc:observation.barcode,
    markets:'United States',smoke_free_clean_air_delivery:'283',pm25_cadr:'280',integrated_energy_factor_cfm_w:'8.4'};
  const source:typeof globalThis.fetch = async url => Response.json(String(url).includes('/api/views/')
    ? {id:'gaa3-swy6',rowsUpdatedAt:1700000000} : String(url).includes('count(*)') ? [{total:'1'}] : [row]);
  const lookup = async () => (await (await fetch(post('matches',{asin:observation.asin}))).json() as any).match;
  await syncEnergy(env.DB,'air-cleaner',source);
  await fetch(post('submissions',observation));
  assert.equal(await lookup(),null);
  const decision = {asin:observation.asin,status:'verified',revision:1,note:'Checked identity'};
  assert.ok((await fetch(post('admin/submissions',decision,reviewer))).ok);
  assert.deepEqual((await lookup()).energy.air,{pm25:280,ief:8.4});
  database.sqlite.exec('UPDATE energy_bucket SET fetched=0');
  assert.equal((await lookup()).energy,null);
  for (const bad of ['', '8.4 cfm/W', 'N/A', '-3']) {
    const index = buildIndex([{...row,integrated_energy_factor_cfm_w:bad}],'air-cleaner');
    assert.equal(index['00689122023021'].air,undefined);
  }
});

test('reviewers publish only typed, variant-bound claim evidence and reopening revokes it',async()=>{
  const {fetch,database} = environment(reviewEnv);
  const product = {...observation,category:'t-shirt',specs:{cotton:100}};
  const source = {kind:'recycled-cotton',tier:'manufacturer',percent:100,url:'https://textile.example/record'};
  const decision = {asin:product.asin,revision:1,status:'verified',note:'private review reason'};
  const lookup = async () => (await (await fetch(post('matches',{asin:product.asin}))).json() as any).match;
  const decide = (evidence:unknown,extra={}) => fetch(post('admin/submissions',{...decision,evidence,...extra},reviewer));
  assert.equal((await fetch(post('submissions',{...product,evidence:[source]}))).status,400);
  assert.equal((await fetch(post('submissions',product))).status,200);
  assert.equal((await fetch(post('admin/submissions',{...decision,evidence:[source]}))).status,401);
  for (const patch of [{url:'http://example.org'}, {url:'https://www.amazon.com/dp/ABCD'}, {url:'javascript:void(0)'},
    {url:'https://test:pw@brand.example'}, {url:'https://127.0.0.1'}, {kind:'eco'}, {kind:'energy-star'}, {kind:'gots',percent:undefined},
    {percent:0},{percent:101},{percent:undefined},{checkedAt:'2020-01-01'},{note:'secret'},{tier:'listing'}]) {
    assert.equal((await decide([{...source,...patch}])).status,400,JSON.stringify(patch));
  }
  assert.equal((await decide([source,source])).status,400);
  assert.equal((await decide([source],{status:'rejected'})).status,400);
  assert.equal(await lookup(),null);
  assert.equal((await decide([source])).status,200);
  assert.equal((await decide([source])).status,409);
  const match = await lookup();
  assert.deepEqual(match.evidence,[{...source,checkedAt:match.evidence[0].checkedAt}]);
  assert.ok(Number.isFinite(Date.parse(match.evidence[0].checkedAt)));
  assert.doesNotMatch(JSON.stringify(match),/private review|specs|note|score|grade/);
  database.sqlite.exec("UPDATE submission SET claim_evidence=json_set(claim_evidence,'$[0].checkedAt','2020-01-01')");
  assert.equal((await lookup()).evidence,undefined);
  assert.equal((await decide(undefined,{revision:2,status:'pending'})).status,200);
  assert.equal(await lookup(),null);
  assert.equal((await decide(undefined,{revision:3})).status,200);
  assert.equal((await lookup()).evidence,undefined);
});

const waterRow = {brand:'Test',model:'T-100',codes:observation.barcode,value:'1.5',eligible:true};
const fixtures = {'bath-faucet':[waterRow],showerhead:[],'irrigation-controller':[],'ro-system':[]};
const saferRow = {program:'Safer Choice',category:'Consumer Product',sector:'Dish Soaps',company_name:'Soap Co.',
  product_name:'Example Clear',company_in_good_standing:true,product_url:'https://www.epa.gov/saferchoice/products#search=sample1',
  upcs:Number(observation.barcode),gtins:null};

test('WaterSense drops ambiguous models, accessories, invalid codes and conflicting specs', async()=>{
  for (const row of [{...waterRow,eligible:false},{...waterRow,model:'T-1XX'},{...waterRow,model:'123*'},
      {...waterRow,codes:'1234'}, {...waterRow,value:'n/a'}]) {
    assert.equal(buildCandidates({...fixtures,'bath-faucet':[row]},[]).size,0);
  }
  assert.equal(buildCandidates({...fixtures,'bath-faucet':[waterRow,{...waterRow,value:'1.2'}]},[]).size,0);
  const {env} = environment(reviewEnv);
  const snapshot = new Date().toISOString().slice(0,10);
  await saveCandidates(env.DB,buildCandidates(fixtures,[]),snapshot);
  const p = {...observation,category:'bath-faucet' as const,brand:'TEST',model:'t-100',specs:{flow:1.5}};
  assert.equal((await findCandidate(env.DB,p))?.kind,'watersense');
  for (const patch of [{specs:{flow:1.2}},{barcode:'026508295632'},{model:'T100'},{brand:'Another'},{category:'showerhead' as const}])
    assert.equal(await findCandidate(env.DB,{...p,...patch}),undefined);
  await saveCandidates(env.DB,buildCandidates({...fixtures,'bath-faucet':[]},[saferRow]),snapshot);
  assert.equal(await findCandidate(env.DB,p),undefined);
  await assert.rejects(saveCandidates(env.DB,buildCandidates(fixtures,[]),new Date(Date.now()-86400000).toISOString().slice(0,10)),/Newer/);
  assert.equal(await findCandidate(env.DB,p),undefined);
});

test('Safer Choice requires a current consumer record and an unambiguous valid code across the full table',()=>{
  const water = {...fixtures,'bath-faucet':[]};
  const build = (rows:Parameters<typeof buildCandidates>[1])=>buildCandidates(water,rows).size;
  assert.equal(build([saferRow,saferRow]),1);
  assert.equal(build([{...saferRow,gtins:saferRow.upcs,upcs:null}]),1);
  for (const patch of [{program:'DfE'},{category:'Industrial'},{company_in_good_standing:null},
      {sector:'Other'},{product_url:'https://www.epa.gov.example.org/saferchoice/products#search=sample1'}]) {
    assert.equal(build([{...saferRow,...patch}]),0);
    assert.equal(build([saferRow,{...saferRow,...patch}]),0);
  }
  for (const upcs of [saferRow.upcs+1,12345678901,0]) assert.equal(build([{...saferRow,upcs}]),0);
  assert.equal(build([saferRow,{...saferRow,product_name:'Other variant'},saferRow]),0);
  assert.equal(recentSnapshot('2026-03-01',Date.parse('2026-03-31')),false);
  assert.equal(recentSnapshot('2026-03-01',Date.parse('2026-03-30')),true);
  assert.equal(recentSnapshot('2026-03-01',Date.parse('2026-02-28')),false);
});

test('EPA candidates are private, expire and never turn an identity decision into a published claim',async()=>{
  const {fetch,env,database} = environment(reviewEnv);
  const p = {...observation,category:'dish-soap',specs:{count:1}};
  const index = buildCandidates(fixtures,[saferRow]);
  const today = new Date().toISOString().slice(0,10);
  await saveCandidates(env.DB,index,today);
  const response = await fetch(post('submissions',p));
  assert.equal(response.status,200);
  assert.doesNotMatch(await response.text(),/candidate|Example Clear/);
  const candidate = async() => ((await (await fetch(listQueue())).json()) as any).items[0].candidate;
  assert.equal((await candidate()).url,saferRow.product_url);
  database.sqlite.exec("UPDATE evidence_candidate_bucket SET snapshot='2020-01-01'");
  assert.equal(await candidate(),undefined);
  await saveCandidates(env.DB,index,today);
  const lookup = async()=>((await (await fetch(post('matches',{asin:p.asin}))).json()) as any).match;
  assert.equal(await lookup(),null);
  assert.equal((await fetch(post('admin/submissions',{asin:p.asin,revision:1,status:'verified',note:'identity only'},reviewer))).status,200);
  assert.equal((await lookup()).evidence,undefined);
  assert.equal((await lookup()).candidate,undefined);
});

const clientA = '11111111-1111-4111-8111-111111111111';
const clientB = '22222222-2222-4222-8222-222222222222';
const aiRequest = (overrides = {}) => {
  const request = post('ai/analysis',{...observation,...overrides});
  request.headers.set('Origin','chrome-extension://'+'a'.repeat(32));
  request.headers.set('X-EcoPick-Client',clientA);
  request.headers.set('CF-Connecting-IP','192.0.2.43');
  return request;
};
const aiEnv = {...reviewEnv,PINAIC_API_KEY:'mock-only',AI_DAILY_LIMIT:'1'};
const advice = {insight:'Power use depends on run time.',check:'Check filter replacement intervals.',
  compare:'Compare at the same clean air delivery rate.'};

test('AI only accepts valid extension misses and respects server gates',async()=>{
  const {fetch,env} = environment(reviewEnv);
  assert.equal((await fetch(aiRequest())).status,503);
  Object.assign(env,aiEnv);
  assert.equal((await fetch(post('ai/analysis',observation))).status,403);
  for (const input of [{title:'Private'},{url:'https://example.test'},{model:'@email'},{category:'unknown'}]) {
    assert.equal((await fetch(aiRequest(input))).status,400);
  }
  env.AI_RATE_LIMITER = {limit:async()=>({success:false})};
  assert.equal((await fetch(aiRequest())).status,429);
  env.AI_RATE_LIMITER = undefined;
  env.AI_DAILY_LIMIT='0';
  assert.equal((await fetch(aiRequest())).status,503);
  env.AI_DAILY_LIMIT='1';
  await fetch(post('submissions',observation));
  assert.equal((await fetch(aiRequest({model:'different'}))).status,409);
  assert.ok((await fetch(post('admin/submissions',{asin:observation.asin,revision:1,status:'verified',note:'Checked listing'},reviewer))).ok);
  assert.equal((await fetch(aiRequest())).status,409);
});

test('AI deduplicates requests, minimizes provider input, separates advice from evidence and caps spend',async()=>{
  const {fetch,database,env} = environment(aiEnv);
  const status=(model=observation.model)=>{
    const initial=aiRequest({model});
    initial.headers.set('X-EcoPick-Client',clientB);
    return fetch(new Request(api('ai/analysis/status'),initial));
  };
  const original = globalThis.fetch;
  const calls:Request[] = [];
  let release!:()=>void;
  const gate = new Promise<void>(resolve=>{release=resolve});
  let entered!:()=>void;
  const started = new Promise<void>(resolve=>{entered=resolve});
  globalThis.fetch = async (url,init)=>{
    calls.push(new Request(url,init));
    entered();
    await gate;
    return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(advice)}]}]});
  };
  try {
    const first = fetch(aiRequest());
    await Promise.race([started,first]);
    assert.equal(calls.length,1);
    assert.equal((await fetch(aiRequest())).status,409);
    env.AI_RATE_LIMITER={limit:async()=>({success:false})};
    assert.equal((await status('Another model')).status,410);
    assert.equal((await status()).status,202);
    assert.deepEqual(await (await status()).json(),{pending:true});
    assert.equal(database.sqlite.prepare('SELECT COUNT(*) n FROM ai_guidance').get()?.n,1);
    release();
    const result = await (await first).json() as any;
    assert.deepEqual(result.advice,advice);
    assert.equal(result.cached,false);
    const ready=await status();
    assert.equal(ready.status,200);
    assert.equal(ready.headers.get('X-EcoPick-Remaining'),'1');
    assert.deepEqual(await ready.json(),{...result,cached:true});
    assert.equal(database.sqlite.prepare('SELECT SUM(calls) n FROM ai_install_usage').get()?.n,1);
    env.AI_RATE_LIMITER=undefined;
    const req = calls[0];
    assert.equal(req.url,'https://api.pinaic.com/v1/responses');
    assert.equal(req.redirect,'manual');
    assert.equal(req.headers.get('X-EcoPick-Client'),null);
    assert.equal(req.headers.get('Authorization'),'Bearer mock-only');
    const body = await req.json() as any;
    assert.equal(body.model,'gpt-6.1-terra');
    assert.equal(body.store,false);
    assert.equal(body.text.format.strict,true);
    assert.deepEqual(Object.keys(JSON.parse(body.input)).sort(),['brand','category','model','specifications']);
    assert.ok(!body.input.includes(observation.asin) && !body.input.includes(observation.barcode));
    assert.equal((await (await fetch(aiRequest())).json() as any).cached,true);
    assert.equal((await (await fetch(aiRequest({asin:'ZZCLEAN002'}))).json() as any).cached,true);
    assert.equal((await fetch(aiRequest({specs:{watts:50}}))).status,429);
    assert.equal(calls.length,1);
    assert.deepEqual((await (await fetch(listQueue())).json() as any).items,[]);
    await fetch(post('submissions',observation));
    const [item] = (await (await fetch(listQueue())).json() as any).items;
    assert.deepEqual(item.ai.advice,advice);
    assert.deepEqual(item.evidence,[]);
    assert.deepEqual(await (await fetch(post('matches',{asin:observation.asin}))).json(),{match:null});
    database.sqlite.exec('UPDATE ai_guidance SET expires=0');
    assert.equal((await status()).status,410);
    assert.equal(calls.length,1);
    assert.equal((await fetch(aiRequest())).status,429);
    assert.equal((await (await fetch(listQueue())).json() as any).items[0].ai,undefined);
  } finally { release(); globalThis.fetch = original; }
});

test('analysis status is read-only, rejects ineligible callers and stops after a failed job',async()=>{
  const {fetch,env,database}=environment(aiEnv);
  const status=()=>new Request(api('ai/analysis/status'),aiRequest());
  const original=globalThis.fetch;
  let calls=0;
  globalThis.fetch=async()=>{calls++;return new Response(null,{status:503});};
  try {
    const noClient=status();
    noClient.headers.delete('X-EcoPick-Client');
    assert.equal((await fetch(noClient)).status,400);
    assert.equal((await fetch(post('ai/analysis/status',observation))).status,403);
    env.API_RATE_LIMITER={limit:async()=>({success:false})};
    assert.equal((await fetch(status())).status,429);
    env.API_RATE_LIMITER=undefined;
    assert.equal((await fetch(status())).status,410);
    assert.equal(calls,0);
    assert.equal((await fetch(aiRequest())).status,502);
    assert.equal((await fetch(status())).status,410);
    assert.equal(calls,1);
    assert.equal(database.sqlite.prepare('SELECT SUM(calls) n FROM ai_install_usage').get()?.n,1);
    assert.equal(database.sqlite.prepare('SELECT COUNT(*) n FROM ai_guidance').get()?.n,0);
  } finally {globalThis.fetch=original;}
});

test('AI failures stay private, release reservations and count against the daily limit',async()=>{
  const {fetch,database} = environment({...aiEnv,AI_DAILY_LIMIT:'4'});
  const original = globalThis.fetch;
  try {
    for (const data of [{status:'incomplete'},{output_text:'untrusted provider error'},
        {output_text:JSON.stringify({...advice,check:'https://example.com/'})},
        {output_text:JSON.stringify({...advice,insight:'Eco score 98/100'})}]) {
      globalThis.fetch = async()=>Response.json(data);
      const response = await fetch(aiRequest());
      assert.equal(response.status,502);
      assert.doesNotMatch(await response.text(),/untrusted|example.com|mock-only|98/);
      assert.equal(database.sqlite.prepare('SELECT * FROM ai_guidance').get(),undefined);
    }
    assert.equal((await fetch(aiRequest())).status,429);
  } finally { globalThis.fetch=original; }
});

test('AI never follows a provider redirect or exposes its destination',async()=>{
  const {fetch,database} = environment(aiEnv);
  const original = globalThis.fetch;
  let calls=0;
  globalThis.fetch = async (url,init)=>{
    calls++;
    assert.equal(new Request(url,init).redirect,'manual');
    return Response.redirect('https://example.org/secret-destination',307);
  };
  try {
    const result = await fetch(aiRequest());
    assert.equal(result.status,502);
    assert.equal(calls,1);
    assert.doesNotMatch(await result.text(),/secret-destination|example.org|mock-only/);
    assert.equal(database.sqlite.prepare('SELECT * FROM ai_guidance').get(),undefined);
  } finally { globalThis.fetch=original; }
});

const indexedPhone = {asin:'ZZPHONE101',category:'smartphone',brand:'Google',model:'Pixel 7',barcode:'',specs:{}};
const autoRequest = (item:object)=>{
  const request = aiRequest(item);
  request.headers.set('X-EcoPick-Auto','1');
  return request;
};
const header = 'manufacturer,name,subcategory,gwp_total,report_date,sources\n';
const reportsCsv = header + 'Google,Pixel 7,Smartphone,70,October 2022,https://www.gstatic.com/example.pdf\n'
  + Array.from({length:505},(_,i)=>'Dell,M'+i+' Monitor,Monitor,115,2022,https://i.dell.com/'+i+'.pdf').join('\n');

test('report index excludes ambiguous records, unknown domains and category mismatches',async()=>{
  const {indexReports,findReport,syncReports} = await import('../src/worker/reports');
  const input = header+[
    'Dell,A1 Monitor,Monitor,80,2020,https://i.dell.com/a.pdf',
    'Dell,a1,Monitor,82,2020,https://i.dell.com/b.pdf',
    'Apple,Phone,Smartphone,20,2021,https://www.apple.com.example.org/report.pdf',
    'Google,Pixel 7,Smartphone,0,2022,https://www.gstatic.com/report.pdf',
    'Google,"Pixel, 9",Smartphone,78,2024,https://www.gstatic.com/report.pdf',
  ].join('\r\n');
  assert.equal(indexReports(input).size,1);
  assert.throws(()=>indexReports(input+'\n"unterminated'));
  const {env} = environment();
  await syncReports(env.DB,async()=>new Response(reportsCsv));
  assert.equal((await findReport(env.DB,{...indexedPhone,category:'smartphone',model:'PIXEL 7'}))?.kg,70);
  for (const change of [{brand:'Apple'},{model:'Pixel 7 Pro'},{model:'Pixel 7 128GB'},{category:'tablet' as const}]) {
    assert.equal(await findReport(env.DB,{...indexedPhone,category:'smartphone',...change}),undefined);
  }
});

test('one bounded report refresh per week, with conditional requests, failure backoff and expiry',async()=>{
  const {findReport,syncReports} = await import('../src/worker/reports');
  const {env,database,fetch} = environment(reviewEnv);
  assert.equal((await fetch(post('admin/reports',{},key))).status,401);
  const now=Date.now()-1000,day=86400000;
  let calls=0;
  const mock:typeof globalThis.fetch=async(url,init)=>{
    calls++;
    const req=new Request(url,init);
    assert.equal(req.method,'GET');
    assert.equal(new URL(req.url).host,'api.github.com');
    assert.ok(!req.url.includes('ZZPHONE'));
    assert.equal(req.headers.get('Authorization'),null);
    if (calls===1) return new Response(reportsCsv,{headers:{ETag:'"snapshot"'}});
    assert.equal(req.headers.get('If-None-Match'),'"snapshot"');
    if (calls===2) return new Response(null,{status:304});
    return new Response(header);
  };
  await Promise.all([syncReports(env.DB,mock,now),syncReports(env.DB,mock,now)]);
  assert.equal(calls,1);
  assert.equal((await syncReports(env.DB,mock,now+6*day)).entries,506);
  assert.equal((await syncReports(env.DB,mock,now+7*day)).entries,506);
  assert.equal(calls,2);
  await assert.rejects(syncReports(env.DB,mock,now+14*day));
  assert.equal((await syncReports(env.DB,mock,now+14*day+300)).entries,506);
  assert.equal(calls,3);
  database.sqlite.prepare('UPDATE report_sync SET fetched=?').run(now);
  const phone = {...indexedPhone,category:'smartphone' as const};
  assert.equal((await findReport(env.DB,phone))?.kg,70);
  database.sqlite.prepare('UPDATE report_sync SET fetched=?').run(now-31*day);
  assert.equal(await findReport(env.DB,phone),undefined);
});

test('pending reports skip paid auto calls and require a separate, exact reviewer selection',async()=>{
  const {syncReports}=await import('../src/worker/reports');
  const {env,fetch,database}=environment(aiEnv);
  const submit=(p:object)=>fetch(post('submissions',p));
  const queue=async()=>((await (await fetch(listQueue())).json()) as any).items;
  const lookup=async()=>((await (await fetch(post('matches',{asin:indexedPhone.asin}))).json()) as any).match;
  const review=(revision:number,status:string,reportId?:string)=>fetch(post('admin/submissions',{
    asin:indexedPhone.asin,revision,status,note:'Checked the exact configuration',reportId},reviewer));
  await submit(indexedPhone);
  assert.equal((await queue())[0].report,undefined);
  await syncReports(env.DB,async()=>new Response(reportsCsv));
  const {report}= (await queue())[0];
  assert.equal(report.kg,70);
  assert.equal(await lookup(),null);
  assert.deepEqual(await (await fetch(autoRequest(indexedPhone))).json(),{skipped:'source'});
  assert.equal(database.sqlite.prepare('SELECT * FROM ai_install_usage').get(),undefined);
  assert.equal((await review(1,'verified','a'.repeat(64))).status,409);
  assert.equal((await review(1,'verified')).status,200);
  assert.equal((await lookup()).reviewedReport,undefined);
  assert.equal((await review(2,'pending')).status,200);
  assert.equal((await review(3,'verified',report.id)).status,200);
  const match=await lookup();
  assert.equal(match.reviewedReport.kg,70);
  assert.equal(match.reviewedReport.id,undefined);
  assert.equal(match.evidence,undefined);
  assert.equal(match.rating,undefined);
  assert.equal((await review(4,'pending')).status,200);
  assert.equal(await lookup(),null);
  await submit({...indexedPhone,category:'headphones',asin:'ZZBUDS0101',brand:'Apple',model:'MFHP4LL/A'});
  const pods=(await queue()).find((item:any)=>item.product.asin==='ZZBUDS0101').report;
  assert.equal(pods.recycled,40);
  assert.equal(pods.repair.score,0);
});

test('auto and manual share 30 attempts per installation, with independent quotas on one IP',async()=>{
  const {fetch,database} = environment({...reviewEnv,PINAIC_API_KEY:'mock-only'});
  const original=globalThis.fetch;
  let calls=0;
  globalThis.fetch=async()=>++calls===1 ? new Response(null,{status:503}) : Response.json({output_text:JSON.stringify(advice)});
  try {
    for (const value of ['', 'arbitrary-id']) {
      const bad=aiRequest();
      if (value) bad.headers.set('X-EcoPick-Client',value);
      else bad.headers.delete('X-EcoPick-Client');
      assert.equal((await fetch(bad)).status,400);
    }
    assert.equal(calls,0);
    assert.equal((await fetch(autoRequest(observation))).status,502);
    for (let i=1;i<29;i++) {
      const r=await fetch((i%2 ? aiRequest : autoRequest)({model:'Model '+i}));
      assert.equal(r.status,200);
      assert.equal(r.headers.get('X-EcoPick-Remaining'),String(29-i));
    }
    const results=await Promise.all(['One','Two'].map(model=>fetch(autoRequest({model}))));
    assert.deepEqual(results.map(r=>r.status).sort(),[200,429]);
    assert.equal(calls,30);
    const blocked=await fetch(aiRequest({model:'Manual'}));
    assert.equal(blocked.status,429);
    assert.equal(blocked.headers.get('X-EcoPick-Remaining'),'0');
    assert.equal((await blocked.json() as any).error.code,'budget');
    const cached=await fetch(autoRequest({model:'Model 1'}));
    assert.equal((await cached.json() as any).cached,true);
    assert.equal(cached.headers.get('X-EcoPick-Remaining'),'0');
    const another=autoRequest({model:'Model 1'});
    another.headers.set('X-EcoPick-Client',clientB);
    assert.equal((await fetch(another)).headers.get('X-EcoPick-Remaining'),'30');
    assert.equal(calls,30);
    const other=autoRequest({model:'Other'});
    other.headers.set('X-EcoPick-Client',clientB);
    assert.equal((await fetch(other)).headers.get('X-EcoPick-Remaining'),'29');
    const {aiUsage} = await (await fetch(listQueue())).json() as any;
    assert.deepEqual([aiUsage.calls,aiUsage.daily,aiUsage.automatic],[31,30,17]);
    const rows=database.sqlite.prepare('SELECT * FROM ai_install_usage ORDER BY token').all();
    assert.deepEqual(rows.map(row=>row.calls),[30,1]);
    assert.doesNotMatch(JSON.stringify(rows),/192\.0\.2\.43|ZZCLEAN/);
    database.sqlite.exec("UPDATE ai_install_usage SET day='2020-01-01'");
    assert.equal((await fetch(aiRequest({model:'Manual'}))).headers.get('X-EcoPick-Remaining'),'29');
  } finally {globalThis.fetch=original;}
});

test('general analysis shares quota and cache, while category triage stays opt-in and private',async()=>{
  const {fetch} = environment(aiEnv);
  const original = globalThis.fetch;
  const sample={asin:'ZZEXTRA001',category:'unknown',title:'Beechwood garden dibber',breadcrumb:'Garden Tools'};
  const request=(changes={})=>{
    const req=post('ai/analysis',{...sample,...changes});
    req.headers.set('Origin','chrome-extension://'+'a'.repeat(32));
    req.headers.set('X-EcoPick-Client',clientA);
    req.headers.set('X-EcoPick-Auto','1');
    return req;
  };
  const suggestions=async()=>((await (await fetch(listQueue(reviewer,'categories'))).json()) as any).suggestions;
  let calls=0;
  globalThis.fetch=async(url,init)=>{
    calls++;
    const body=await new Request(url,init).json() as any;
    assert.deepEqual(JSON.parse(body.input),{title:sample.title,breadcrumb:sample.breadcrumb});
    assert.ok(body.text.format.schema.required.includes('suggestedCategory'));
    return Response.json({output_text:JSON.stringify({...advice,suggestedCategory:'Garden dibbers'})});
  };
  try {
    for (const raw of [{title:''},{title:'a'.repeat(141)},{breadcrumb:'test@example.com'},
      {title:'Visit https://example.com'},{title:'Garden '+sample.asin},{category:'other'},{url:'PRIVATE'},{specs:{}}])
      assert.equal((await fetch(request(raw))).status,400);
    assert.equal(calls,0);
    assert.equal((await fetch(post('submissions',sample))).status,400);
    const first=await fetch(request());
    assert.equal(first.status,200);
    assert.equal(first.headers.get('X-EcoPick-Remaining'),'0');
    const result=await first.json() as any;
    assert.equal(result.suggestedCategory,'Garden dibbers');
    assert.equal(result.rating,undefined);
    assert.deepEqual(await suggestions(),[]);
    assert.equal((await (await fetch(request())).json() as any).cached,true);
    assert.equal((await fetch(aiRequest())).status,429);
    assert.equal((await fetch(request({title:'Steel dibber'}))).status,429);
    assert.equal((await fetch(post('submissions',{...sample,suggestedCategory:'Fake'}))).status,400);
    for (let i=0;i<2;i++) assert.equal((await fetch(post('submissions',sample))).status,200);
    const rows=await suggestions();
    assert.equal(rows.length,1);
    assert.equal(rows[0].label,'Garden dibbers');
    assert.deepEqual(Object.keys(rows[0]).sort(),['asin','created','label']);
    assert.equal((await fetch(listQueue('invalid','categories'))).status,401);
    const accept={kind:'category',asin:sample.asin,status:'accepted'};
    assert.equal((await fetch(post('admin/submissions',accept,reviewer))).status,200);
    assert.equal((await fetch(post('admin/submissions',accept,reviewer))).status,409);
    assert.deepEqual(await suggestions(),[]);
    assert.deepEqual(await (await fetch(post('matches',{asin:sample.asin}))).json(),{match:null});
    assert.equal(calls,1);
  } finally { globalThis.fetch=original; }
});

test('an exact reviewed source permits manual AI guidance only and keeps its evidence intact',async()=>{
  const {fetch}=environment(aiEnv);
  const original=globalThis.fetch;
  const product={...observation,category:'t-shirt',specs:{cotton:100}};
  const evidence=[{kind:'recycled-cotton',tier:'manufacturer',percent:100,url:'https://textile.example/record'}];
  assert.ok((await fetch(post('submissions',product))).ok);
  assert.ok((await fetch(post('admin/submissions',{asin:product.asin,status:'verified',revision:1,note:'Checked',evidence},reviewer))).ok);
  let calls=0;
  globalThis.fetch=async()=>{calls++; return Response.json({output_text:JSON.stringify(advice)});};
  try {
    const auto=aiRequest(product);
    auto.headers.set('X-EcoPick-Auto','1');
    assert.equal((await fetch(auto)).status,409);
    assert.equal((await fetch(aiRequest({...product,model:'Different'}))).status,409);
    assert.equal(calls,0);
    assert.equal((await fetch(aiRequest(product))).status,200);
    assert.equal(calls,1);
    const {match}=await (await fetch(post('matches',{asin:product.asin}))).json() as any;
    assert.equal(match.evidence[0].url,evidence[0].url);
    assert.equal(match.ai,undefined);
  } finally {globalThis.fetch=original;}
});

const optedIn=(product=indexedPhone)=>{
  const req=post('submissions',product);
  req.headers.set('X-EcoPick-Research','1');
  return req;
};
const officialUrl='https://www.gstatic.com/example-report.pdf';
const fields={model:'Pixel 7',url:officialUrl,date:'2024-01',kg:70,recycled:22,repair:0};
function searched(values:object={},url=officialUrl) {
  return Response.json({status:'completed',output:[
    {type:'web_search_call',status:'completed',action:{sources:[{url}]}},
    {type:'message',content:[{type:'output_text',text:JSON.stringify({...fields,...values})}]},
  ]});
}

test('default global cap of 120 includes legacy attempts, prevents a race across installations and still serves cached guidance',async()=>{
  const {fetch,database,env}=environment(aiEnv);
  database.sqlite.prepare('INSERT INTO ai_budget(day,calls) VALUES(?,119)').run(new Date().toISOString().slice(0,10));
  const original=globalThis.fetch;
  let calls=0;
  globalThis.fetch=async()=>{calls++;return Response.json({output_text:JSON.stringify(advice)});};
  try {
    const a=autoRequest({model:'Model A'}),b=aiRequest({model:'Model B'});
    b.headers.set('X-EcoPick-Client',clientB);
    const results=await Promise.all([fetch(a),fetch(b)]);
    assert.deepEqual(results.map(r=>r.status).sort(),[200,429]);
    const blocked=results.find(r=>r.status===429)!;
    assert.equal((await blocked.json() as any).error.code,'global-budget');
    assert.equal(blocked.headers.get('X-EcoPick-Remaining'),null);
    const {aiUsage}=await (await fetch(listQueue())).json() as any;
    assert.deepEqual([aiUsage.calls,aiUsage.globalLimit],[120,120]);
    env.AI_GLOBAL_DAILY_LIMIT='invalid';
    const cached=await fetch(aiRequest({model:results[0].ok?'Model A':'Model B'}));
    assert.equal((await cached.json() as any).cached,true);
    const newRequest=aiRequest({model:'Model C'});
    newRequest.headers.set('X-EcoPick-Client',crypto.randomUUID());
    assert.equal((await fetch(newRequest)).status,429);
    assert.equal(calls,1);
  } finally {globalThis.fetch=original;}
});

test('manufacturer research is opt-in, one search per model, private until separately checked per ASIN',async()=>{
  const {researchNext}=await import('../src/worker/research');
  const {fetch,env,database}=environment({...aiEnv,AI_RESEARCH_DAILY_LIMIT:'1',AI_GLOBAL_DAILY_LIMIT:'1'});
  const dashboard=async(status='pending')=>(await (await fetch(listQueue(reviewer,status+'&dashboard=1'))).json()) as any;
  const search=()=>researchNext(env.DB,'mock-only',1,1);
  assert.equal((await fetch(listQueue('wrong','pending&dashboard=1'))).status,401);
  await fetch(post('submissions',indexedPhone));
  assert.equal(await search(),'idle');
  await fetch(optedIn());
  await fetch(optedIn({...indexedPhone,asin:'ZZPHONE102',model:'PIXEL 7'}));
  assert.equal((await dashboard()).stats.waiting,1);
  assert.equal(await researchNext(env.DB,'mock-only',0,1),'disabled');
  const original=globalThis.fetch,requests:Request[]=[];
  globalThis.fetch=async(url,init)=>{requests.push(new Request(url,init));return searched();};
  try {
    const results=await Promise.all([search(),search()]);
    assert.ok(results.includes('candidate'));
    assert.equal(requests.length,1);
    const req=requests[0];
    assert.equal(req.url,'https://api.pinaic.com/v1/responses');
    const body=await req.json() as any;
    assert.deepEqual(Object.keys(JSON.parse(body.input)).sort(),['brand','category','model']);
    assert.equal(body.max_tool_calls,1);
    assert.deepEqual(body.tools[0].filters.allowed_domains,['www.gstatic.com']);
    assert.equal(await search(),'idle');
    const {items,stats,aiUsage}=await dashboard('reports');
    assert.deepEqual([stats.candidates,stats.pending,aiUsage.research,aiUsage.calls],[1,2,1,0]);
    assert.equal(items.length,2);
    const report=items[0].report;
    assert.equal(report.repair.score,0);
    assert.equal(report.id,items[1].report.id);
    const lookup=async()=>(await (await fetch(post('matches',{asin:indexedPhone.asin}))).json() as any).match;
    assert.equal(await lookup(),null);
    assert.equal((await fetch(aiRequest())).status,429);
    assert.equal(database.sqlite.prepare('SELECT * FROM ai_install_usage').get(),undefined);
    const review=(revision:number,status:string,reportId?:string)=>fetch(post('admin/submissions',{
      asin:indexedPhone.asin,note:'checked',revision,status,reportId},reviewer));
    assert.equal((await review(1,'verified','f'.repeat(64))).status,409);
    assert.equal((await review(1,'verified')).status,200);
    assert.equal((await lookup()).reviewedReport,undefined);
    await review(2,'pending');
    assert.equal((await review(3,'verified',report.id)).status,200);
    const match=await lookup();
    assert.equal(match.reviewedReport.kg,70);
    assert.equal(match.rating,undefined);
    assert.equal((await dashboard()).stats.published,1);
    assert.equal((await dashboard('reports')).items.length,1);
    await review(4,'pending');
    database.sqlite.exec('UPDATE report_research SET retry_at=0');
    assert.equal((await review(5,'verified',report.id)).status,409);
    assert.equal(await lookup(),null);
    assert.equal(requests.length,1);
  } finally {globalThis.fetch=original;}
});

test('search rejects unsupported tools, unrelated domains, wrong models, fabricated links and invalid metrics',async()=>{
  const {researchNext}=await import('../src/worker/research');
  const original=globalThis.fetch;
  const bad='https://www.gstatic.com.example.org/file.pdf';
  try {
    for (const response of [Response.json({output_text:JSON.stringify(fields)}),searched({url:bad},bad),
      searched({model:'Pixel 7 Pro'}),searched({date:'2024-02-31'}),searched({url:officialUrl+'?other'}),
      searched({kg:0}),searched({repair:11}),searched({recycled:101}),new Response(null,{status:503})]) {
      const {env,fetch}=environment(aiEnv);
      await fetch(optedIn());
      let calls=0;
      globalThis.fetch=async()=>{calls++;return response;};
      assert.equal(await researchNext(env.DB,'mock-only',1,2),'failed');
      assert.equal(await researchNext(env.DB,'mock-only',1,2),'idle');
      const data=await (await fetch(listQueue(reviewer,'pending&dashboard=1'))).json() as any;
      assert.equal(data.stats.failed,1);
      assert.equal(data.items[0].report,undefined);
      await fetch(optedIn({...indexedPhone,asin:'ZZPHONE555',model:'Pixel 8'}));
      assert.equal(await researchNext(env.DB,'mock-only',1,2),'budget');
      assert.equal(calls,1);
    }
  } finally {globalThis.fetch=original;}
});

test('free report matches and unsupported manufacturers never trigger paid searches',async()=>{
  const {syncReports}=await import('../src/worker/reports');
  const {researchNext}=await import('../src/worker/research');
  const {env,fetch,database}=environment(aiEnv);
  await fetch(optedIn({...indexedPhone,brand:'Other'}));
  assert.equal(await researchNext(env.DB,'mock-only',1,1),'idle');
  await syncReports(env.DB,async()=>new Response(reportsCsv));
  await fetch(optedIn({...indexedPhone,asin:'ZZPHONE108'}));
  assert.equal(await researchNext(env.DB,'mock-only',1,1),'indexed');
  assert.equal(database.sqlite.prepare('SELECT * FROM ai_budget').get(),undefined);
});

test('scheduled discovery is off by default, shares the daily cap and respects no-match cooldown',async()=>{
  const {fetch,env,database}=environment({...aiEnv,AI_GLOBAL_DAILY_LIMIT:'1'});
  const original=globalThis.fetch;
  let attempts=0;
  globalThis.fetch=async url=>{
    const u=new URL(String(url));
    if (u.host==='api.github.com') return new Response(reportsCsv);
    if (u.host==='api.pinaic.com') {
      attempts++;
      return searched({url:'',model:'',date:'',kg:null,recycled:null,repair:null});
    }
    return Response.json(u.pathname.startsWith('/api/views/') ? {id:u.pathname.split('/').at(-1),rowsUpdatedAt:1700000000}
      : u.search.includes('count(*)') ? [{total:'1'}] : [{pd_id:'1234567',brand_name:observation.brand,
        model_number:observation.model,upc:observation.barcode,markets:'United States',display_type:'Computer Monitor'}]);
  };
  try {
    await fetch(optedIn({...indexedPhone,model:'Pixel 8'}));
    const tick=()=>worker.scheduled({} as ScheduledController,env);
    await tick();
    assert.equal(attempts,0);
    env.AI_RESEARCH_DAILY_LIMIT='2';
    await tick();
    await tick();
    assert.equal(attempts,1);
    const data=await (await fetch(listQueue(reviewer,'pending&dashboard=1'))).json() as any;
    assert.equal(data.stats.missing,1);
    assert.equal(data.aiUsage.researchLimit,1);
    assert.equal(data.stats.indexed,506);
    assert.equal(data.items[0].report,undefined);
    assert.equal((await fetch(aiRequest())).status,429);
    database.sqlite.exec("UPDATE ai_budget SET day='2020-01-01'");
    await tick();
    assert.equal(attempts,1);
    assert.equal(database.sqlite.prepare('SELECT * FROM ai_budget').get(),undefined);
  } finally {globalThis.fetch=original;}
});
