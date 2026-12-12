import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { URL } from 'node:url';
import { blank, gtin, validate, type Product, type Draft, type Revision } from '../review/model';
import worker from '../review/worker';
import { latestAir, parseAir, syncAir } from '../review/air';
import { matchAir, parseDetails, type Listing } from '../review/matching';

const origin = 'http://127.0.0.1:8792';
const base: Draft = { ...blank(), name: 'Sample', reviewer: 'Test', asin: 'ZZPAPER001', brand: 'Brand',
  mpn: 'M-11', barcode: '780366067106', sheets: '2500', source: 'https://example.org/product', decision: 'verified' };

function setup() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../review/migrations/0001_review.sql', import.meta.url), 'utf8'));
  db.exec(readFileSync(new URL('../review/migrations/0002_energy_star.sql', import.meta.url), 'utf8'));
  db.exec(readFileSync(new URL('../review/migrations/0003_air_listing.sql', import.meta.url), 'utf8'));
  const reviews = {
    prepare(sql: string) {
      const statement = db.prepare(sql);
      return {
        first: async () => statement.get(),
        all: async () => ({ results: statement.all() }),
        bind: (...values: (string | number | null)[]) => ({
          all: async () => ({ results: statement.all(...values) }),
          run: async () => ({ meta: sql.includes('?1')
            ? statement.run(Object.fromEntries(values.map((value, i) => [String(i + 1), value])))
            : statement.run(...values) }),
        }),
      };
    },
  };
  const fetch = (request: Request) => worker.fetch(request, { REVIEWS: reviews as unknown as D1Database });
  const headers = { 'X-EcoPick-Review': '1', 'Content-Type': 'application/json', Origin: origin };
  const get = async <T>(path: string) => (await fetch(new Request(origin + '/api/' + path, { headers }))).json() as Promise<T>;
  async function save(draft: Draft, version: number, from = origin) {
    const body = JSON.stringify({draft, version});
    return fetch(new Request(origin + '/api/products', {
      method: 'POST', body, headers: { ...headers, Origin: from, 'Content-Length': String(Buffer.byteLength(body)) },
    }));
  }
  return { get, save, fetch, database: reviews as unknown as D1Database };
}

test('review catalog starts pending with independent identity and original evidence', async () => {
  const { get, save } = setup();
  const rows = await get<Product[]>('products');
  assert.equal(rows.length, 30);
  assert.equal(new Set(rows.map(p => p.draft.asin)).size, 30);
  assert.equal(rows.filter(p => p.draft.pcr !== '').length, 8);
  assert.equal(rows.filter(p => p.draft.barcode).length, 2);
  for (const { draft, research } of rows) {
    const urls = research!.evidence.map(source => source.url);
    assert.equal(new Set(urls).size, urls.length, draft.asin);
    assert.equal(validate({ ...draft, reviewer: 'Test' }), null, draft.asin);
    assert.equal(draft.decision, 'pending');
    assert.equal(draft.web || draft.extension, false);
  }
  const original = rows.find(p => p.draft.asin === 'B00154Z0L4')!;
  const edit = { ...original.draft, reviewer: 'Test', note: 'Recheck carton' };
  assert.equal((await save(edit, -1)).status, 409);
  assert.equal((await save(edit, 0)).status, 200);
  assert.equal((await save(edit, 0)).status, 409);
  const updated = (await get<Product[]>('products')).find(p => p.draft.asin === edit.asin)!;
  assert.deepEqual(updated.research, original.research);
  assert.deepEqual(updated.draft, edit);
  assert.equal((await save({...edit, decision: 'rejected', note: 'Wrong pack'}, 1)).status, 200);
  const history = await get<Revision[]>('history/' + edit.asin);
  assert.deepEqual(history.map(r => [r.version, r.draft.decision]), [[2,'rejected'],[1,'pending']]);
});

test('review GTIN comparison preserves aliases but prevents conflicting verified packs', async () => {
  const { save } = setup();
  assert.equal(gtin(base.barcode), '00780366067106');
  for (const invalid of ['00000000','780366067107','78036606710','78036606710X']) assert.equal(gtin(invalid), null);
  assert.equal((await save(base,-1)).status, 200);
  assert.equal((await save(base,-1)).status, 409);
  const alias = { ...base, barcode:'00780366067106', asin:'ZZPAPER002' };
  assert.equal((await save({ ...alias, sheets:'500' },-1)).status, 409);
  assert.equal((await save({ ...alias, mpn:'Other' },-1)).status, 409);
  assert.equal((await save(alias,-1)).status, 200);
});

test('review endpoint checks origin, identity, source, decisions and channel permissions', async () => {
  const { save, fetch } = setup();
  assert.equal((await fetch(new Request(origin+'/api/products'))).status, 403);
  assert.equal((await save(base,-1,'https://example.com')).status, 403);
  for (const edit of [{ web:true }, { decision:'pending', extension:true, permission:base.source },
    { decision:'rejected' }, { pcr:'0' }, { pcr:'101', fiberUrl:base.source },
    { packaging:'plastic' }, { reviewer:'' }, { source:'javascript:alert(1)' }, { sheets:'' }, { barcode:'invalid' }] as Partial<Draft>[]) {
    assert.equal((await save({ ...base, ...edit }, -1)).status, 400);
  }
  assert.equal((await save({ ...base, web:true, permission:base.source }, -1)).status, 200);
});

const air = {
  pd_id:'1000001', brand_name:'Sample', model_number:'AC*', model_name:'AC', markets:'United States, Canada',
  date_certified:'2026-01-01T00:00:00.000', upc:'074000709430; 780366067106; 123; 074000709430',
  room_size_sq_ft:'220', annual_energy_use_kwh_yr:'150.00', integrated_energy_factor_cfm_w:'4.5',
  pm25_cadr:'130', smoke_free_clean_air_delivery:'140',
};

test('air cleaner identities keep source UPCs, US variants and cross-market conflicts separate', () => {
  const other = { ...air, pd_id:'1000002', markets:'Canada', brand_name:'Other', upc:'00074000709430' };
  const models = parseAir(JSON.stringify([air, other, { ...air, pd_id:'1000003', upc:undefined }]));
  assert.equal(models.length, 2);
  assert.equal(models[0].upc, air.upc);
  assert.equal(models[0].model_number, 'AC*');
  assert.deepEqual(models[0].codes, ['00074000709430','00780366067106']);
  assert.deepEqual(models[0].conflicts, ['00074000709430']);
  assert.deepEqual(models[1].codes, []);
  assert.throws(() => parseAir(JSON.stringify([air, air])));
  assert.throws(() => parseAir(JSON.stringify([other])));
  assert.throws(() => parseAir(JSON.stringify([{ ...air, room_size_sq_ft:'unknown' }])));
});

test('ENERGY STAR refresh validates the source before replacing local data and never changes paper reviews', async () => {
  const { database, get, save, fetch: local } = setup();
  const source = (rows: unknown[], count = rows.length, updated = 1800000000): typeof fetch =>
    async url => Response.json(String(url).includes('/api/views/') ? { id:'gaa3-swy6', rowsUpdatedAt:updated,
      columns:[{ fieldName:'pd_id', cachedContents:{ count:String(count) } }] } : rows);
  assert.equal(await get('air'), null);
  assert.equal((await local(new Request(origin+'/api/air',{ method:'POST' }))).status,403);
  assert.equal((await save(base,-1)).status,200);
  const before = await get('products');
  const initial = await syncAir(database,source([air]));
  assert.equal(initial!.models.length,1);
  assert.equal(initial!.sha256.length,64);
  await assert.rejects(syncAir(database,source([air],2)));
  await assert.rejects(syncAir(database,source([air],1,1700000000)));
  await assert.rejects(syncAir(database,async () => new Response(null,{status:503})));
  assert.deepEqual(await latestAir(database),initial);
  const update = await syncAir(database,source([{ ...air, pd_id:'1000004' }],1,1800000001));
  assert.equal(update!.models.length,1);
  assert.equal(update!.models[0].pd_id,'1000004');
  assert.deepEqual(await get('air'),update);
  assert.deepEqual(await get('products'),before);
});

test('Amazon details are bound to one ASIN and only return identifiers', () => {
  const text = 'ASIN\tB0BN2LZ9JH\nBrand Name: BLUEAIR\nItem model number ‎3332111100\nUPC | 689122023021\nGlobal Trade Identification Number 00689122023021\nUnrelated: ignored';
  assert.deepEqual(parseDetails(text,'B0BN2LZ9JH'), { brand:'BLUEAIR', model:'3332111100', barcode:'689122023021' });
  assert.throws(() => parseDetails(text, 'B000000000'));
  assert.throws(() => parseDetails(text+'\nModel Number: 3332111100B', 'B0BN2LZ9JH'));
  assert.throws(() => parseDetails(text+'\nUPC 689122023182', 'B0BN2LZ9JH'));
  assert.throws(() => parseDetails(text+'\nNumber of Packs: 2', 'B0BN2LZ9JH'));
  assert.throws(() => parseDetails('Model Number: 3332111100','B0BN2LZ9JH'));
});

test('matching requires exact brand, model and barcode without variant or identity conflicts', () => {
  const input = { brand:'sample', model:'AC-10', barcode:'00074000709430' };
  const record = { ...air, model_number:'AC-10' };
  const rows = parseAir(JSON.stringify([record]));
  assert.equal(matchAir(input,rows).status,'candidate');
  assert.equal(matchAir({...input,model:'AC10'},rows).status,'conflict');
  assert.equal(matchAir({...input,brand:'Other'},rows).status,'conflict');
  assert.equal(matchAir({...input,barcode:''},rows).status,'partial');
  assert.equal(matchAir({...input,barcode:'074000709431'},rows).status,'invalid');
  assert.equal(matchAir({...input,model:'AC*'},parseAir(JSON.stringify([air]))).status,'partial');
  assert.equal(matchAir(input,parseAir(JSON.stringify([record, {...air,pd_id:'1000004', markets:'Canada'}]))).status,'conflict');
  assert.equal(matchAir(input,parseAir(JSON.stringify([record, {...record,pd_id:'1000005'}]))).status,'conflict');
  assert.equal(matchAir(input,[]).status,'missing');
});

test('preview only shows a current candidate to the local site, with no draft fields', async () => {
  const { database, get, fetch: local } = setup();
  const item = { asin:'ZZCLEAN001', brand:'Sample', model:'AC-10', barcode:'074000709430', version:0 };
  const body = JSON.stringify({...item, raw:'must not persist', approved:true});
  const save = () => local(new Request(origin+'/api/air-listings',{method:'POST', body, headers:{
    Origin:origin, 'X-EcoPick-Review':'1', 'Content-Type':'application/json', 'Content-Length':String(Buffer.byteLength(body)),
  }}));
  const site = 'http://127.0.0.1:8791';
  const preview = (from = site) => local(new Request(origin+'/api/air-preview/'+item.asin,{headers:{ Origin:from }}));
  assert.equal((await save()).status,200);
  assert.equal((await save()).status,409);
  const pending = (await get<Listing[]>('air-listings')).find(r=>r.asin===item.asin)!;
  assert.equal(pending.version,1);
  assert.ok(!('raw' in pending) && !('approved' in pending));
  assert.equal((await preview('https://example.org')).status,403);
  assert.equal(await (await preview()).json(),null);
  const source = (model: string): typeof fetch => async url => Response.json(String(url).includes('/api/views/')
    ? {id:'gaa3-swy6',rowsUpdatedAt:1800000000,columns:[{fieldName:'pd_id',cachedContents:{count:1}}]}
    : [{...air,model_number:model}]);
  await syncAir(database,source(item.model));
  const response = await preview();
  assert.equal(response.headers.get('Access-Control-Allow-Origin'),site);
  const result = await response.json<{ id:string }>();
  assert.equal(result.id,air.pd_id);
  assert.ok(!('barcode' in result) && !('rating' in result));
  await syncAir(database,source('AC-10B'));
  assert.equal(await (await preview()).json(),null);
});

test('the extension can only read the official snapshot through its preview endpoint', async () => {
  const { fetch:local, database } = setup();
  const headers = { 'X-EcoPick-Air':'1', Origin:'chrome-extension://' + 'a'.repeat(32) };
  const path = origin + '/api/extension-air';
  for (const request of [
    new Request(path), new Request(path+'?asin=ZZCLEAN001',{ headers }),
    new Request(path,{ headers, method:'POST' }),
    new Request(path,{ headers:{...headers, Origin:'https://www.amazon.com'} }),
    new Request(origin+'/api/air-listings',{ headers }),
  ]) assert.equal((await local(request)).status,403);
  const snapshot = await syncAir(database,async url => Response.json(String(url).includes('/api/views/')
    ? {id:'gaa3-swy6',rowsUpdatedAt:1800000000,columns:[{fieldName:'pd_id',cachedContents:{count:1}}]} : [air]));
  const response = await local(new Request(path,{headers}));
  assert.deepEqual(await response.json(),snapshot);
  assert.equal(response.headers.has('Access-Control-Allow-Origin'),false);
});
