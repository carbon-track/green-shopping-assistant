import assert from 'node:assert/strict';
import test from 'node:test';
import { airDisplay, airInput, lookupAir, validIdentity } from '../extension/src/air';
import type { AirSnapshot } from '../review/air-model';
import { parsePaperHints, resolveVariant } from '../extension/src/amazon-page';
import { displayedUsageEvents, isUsageEvent } from '../extension/src/usage';

const baseAsin = 'B00ECO1001';
const secondAsin = 'B00ECO1002';
const thirdAsin = 'B00ECO1003';

test('the extension follows selected swatches and never treats a removed selection as a change', () => {
  const initial = resolveVariant(null, { pathAsin: baseAsin, selectedAsin: baseAsin });
  const hover = resolveVariant(initial, { pathAsin: baseAsin, selectedAsin: baseAsin });
  assert.equal(hover.asin, baseAsin);

  const selection = resolveVariant(hover, { pathAsin: baseAsin, selectedAsin: secondAsin });
  assert.equal(selection.asin, secondAsin);
  assert.equal(resolveVariant(selection, { pathAsin: baseAsin, selectedAsin: null }).asin, secondAsin);
});

test('a new URL outranks the previous selected swatch while Amazon updates the page', () => {
  const initial = resolveVariant(null, { pathAsin: baseAsin, selectedAsin: baseAsin });
  const updatedPath = resolveVariant(initial, { pathAsin: secondAsin, selectedAsin: baseAsin });
  assert.equal(updatedPath.asin, secondAsin);

  const removed = resolveVariant(updatedPath, { pathAsin: secondAsin, selectedAsin: null });
  const restored = resolveVariant(removed, { pathAsin: secondAsin, selectedAsin: baseAsin });
  assert.equal(restored.asin, secondAsin);

  const freshSelection = resolveVariant(restored, { pathAsin: secondAsin, selectedAsin: thirdAsin });
  assert.equal(freshSelection.asin, thirdAsin);
});

test('paper hints pass verified pack counts and leave ambiguous ream quantities unknown', () => {
  const title = 'White Copy Paper, 8.5 x 11, 20 lb, 92 Brightness, 500 Sheets, Pack of 5';
  assert.deepEqual(parsePaperHints(title, new Map()), { category: 'copy-paper' });
  assert.deepEqual(parsePaperHints(title, new Map([['sheet count', '2,500']])), {
    category: 'copy-paper',
    specs: { size: 'letter', weightLb: 20, brightness: 92, sheetCount: 2500 },
  });
  assert.deepEqual(parsePaperHints('White Copy Paper, Letter, 20 lb, 92 Bright, 5-Ream Case, 500 Sheets', new Map()), {
    category: 'copy-paper',
  });
  assert.deepEqual(parsePaperHints('A4 White Copy Paper, 20 lb, 92 Bright, 500 Sheets', new Map()), { category: 'other' });
  assert.deepEqual(parsePaperHints('White Glossy Photo Paper, Letter', new Map()), { category: 'other' });
  assert.equal(parsePaperHints('Box of white envelopes', new Map()), undefined);
});

test('extension usage events distinguish recognized pilot displays from other lookups', () => {
  assert.deepEqual(displayedUsageEvents({ state: 'rated', recommendations: [] }), ['pilot-session', 'rated-pilot-session']);
  assert.deepEqual(displayedUsageEvents({ state: 'insufficient-evidence', recommendations: [] }), ['pilot-session']);
  assert.deepEqual(displayedUsageEvents({ state: 'unrecognized', recommendations: [] }), []);
  assert.equal(isUsageEvent('recommendation-click'), true);
  assert.equal(isUsageEvent({ asin: baseAsin }), false);
});

const deviceRows: [string,string][] = [
  ['ASIN',baseAsin], ['Brand Name','BLUEAIR'], ['Item model number','3332111100'],
  ['UPC','689122023021'], ['Global Trade Identification Number','00689122023021'],
  ['Unit Count','1 Count'], ['Number of Packs','1'], ['Other','Ignored'],
];
const identity = { brand:'BLUEAIR', model:'3332111100', barcode:'689122023021' };

test('preview binds Amazon air cleaner details to the active variant, including same-ASIN edits', () => {
  const title = 'Blueair Air Purifiers for Home';
  assert.deepEqual(airInput(title,deviceRows,baseAsin), { identity });
  assert.equal(airInput('Copy paper',deviceRows,baseAsin), null);
  assert.ok('issue' in airInput(title,deviceRows,secondAsin)!);
  for (const rows of [deviceRows.slice(1),deviceRows.slice(0,3),deviceRows.filter(([label]) => label !== 'Brand Name'),
    [...deviceRows,['Model Number','3332111100B'] as [string,string]],
    [...deviceRows,['ASIN',secondAsin] as [string,string]],
    [...deviceRows,['Item Package Quantity','2'] as [string,string]]]) {
    assert.ok('issue' in airInput(title,rows,baseAsin)!);
  }
  for (const name of ['2-pack Air Purifiers','Replacement filters for air purifier','Air Cleaner Bundle','Air purifier pack of 10']) {
    assert.ok('issue' in airInput(name,deviceRows,baseAsin)!);
  }
  assert.equal(validIdentity(identity),true);
  assert.equal(validIdentity({ ...identity, barcode:'689122023022' }),false);
  assert.equal(validIdentity({ ...identity, model:' ' }),false);
});

const currentAir = (): AirSnapshot => ({
  fetchedAt:new Date().toISOString(), updatedAt:'2026-12-12T14:15:19Z', total:1, sha256:'test',
  models:[{ pd_id:'4079328', brand_name:'Blueair', model_number:'3332111100', model_name:'Blue Pure',
    codes:['00689122023021'], conflicts:[], room_size_sq_ft:'439', annual_energy_use_kwh_yr:'193.00',
    integrated_energy_factor_cfm_w:'8.4', smoke_free_clean_air_delivery:'283.0', pm25_cadr:'283.0',
    markets:'United States',date_certified:'2025-01-01' }],
});

test('preview hides values for stale, conflicting or unmatched models', () => {
  const snapshot = currentAir();
  assert.ok('issue' in airDisplay(identity,null));
  assert.ok('issue' in airDisplay(identity,snapshot, Date.parse(snapshot.fetchedAt)+86400000));
  assert.ok('issue' in airDisplay({...identity,model:'3332111100-B'},snapshot));
  assert.ok('issue' in airDisplay(identity,{...snapshot,models:[]}));
  snapshot.models[0].conflicts = [...snapshot.models[0].codes];
  assert.ok('issue' in airDisplay(identity,snapshot));
});

test('preview requests only the fixed snapshot with no page identifiers or cookies', async () => {
  let captured: Request | undefined;
  const result = await lookupAir(identity, async (url,init) => {
    captured = new Request(url,init);
    return Response.json(currentAir());
  });
  assert.equal(captured?.url,'http://127.0.0.1:8792/api/extension-air');
  assert.equal(captured?.method,'GET');
  assert.equal(captured?.body,null);
  assert.equal(captured?.credentials,'omit');
  assert.equal(captured?.referrerPolicy,'no-referrer');
  assert.equal(captured?.redirect,'error');
  assert.deepEqual([...captured!.headers],[['x-ecopick-air','1']]);
  assert.ok('id' in result);
  assert.equal(result.id,'4079328');
  assert.equal(result.annual,'193.00');
  assert.ok(!('grade' in result));
  const offline = await lookupAir(identity,async () => new Response(null,{status:503}));
  assert.ok('issue' in offline && offline.retry);
});
