import { appearance, gradePose } from '../extension/src/pico';
import { picoSvg, poses } from '../extension/src/pico-art';
import { imageURL, listingPreview } from '../extension/src/product-preview';
import { localCandidate, type PublicIndex } from '../src/shared/epa';
import { assessClaims, claimDisplay, detectClaims } from '../extension/src/claims';
import type { ReviewedClaim } from '../src/shared/claims';
import type { Receipt } from '../src/shared/submissions';
import type { AnalysisResponse } from '../src/shared/contracts';
import { readFileSync } from 'node:fs';
import { categories, metrics } from '../src/shared/products';
import { listingIndicator, airEfficiency } from '../src/worker/domain';
import { ledEstimate, reviewedAirScore } from '../extension/src/score';
import { describeProduct, discover, type Product, type Row } from '../extension/src/discovery';
import { canSave, reconcile, validProduct } from '../extension/src/records';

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

function listing(title: string, rows: Row[] = []): Product {
  const found = discover(title, [...deviceRows,...rows], baseAsin);
  assert.ok(found && 'product' in found, title);
  assert.ok(validProduct(found.product));
  return found.product;
}

test('the original six categories retain only typed listing facts, with units and no grade', () => {
  const lamp = listing('Dimmable A19 LED Light Bulbs, 60W equivalent', [
    ['Wattage','8 Watts'], ['Brightness','800 Lumens'], ['Average Life','15,000 Hours'],
    ['Account','Not product data'], ['Price','$9.99'],
  ]);
  assert.equal(lamp.category, 'led-bulb');
  assert.deepEqual(lamp.specs,{lumens:800, watts:8, life:15000, count:1});
  assert.ok(describeProduct(lamp).includes('Calculated efficacy 100 lm/W'));
  assert.doesNotMatch(JSON.stringify(lamp), /grade|Account|product data|Price|equivalent/);
  const screen = listing('27-inch Gaming Monitor', [['Power Consumption','28W'], ['Screen Size','27 Inches'],['Standby Power','0.5 W']]);
  assert.equal(screen.category,'monitor');
  assert.deepEqual(screen.specs, {inches:27, watts:28, standby:0.5});
  const fridge = listing('Compact Mini Fridge', [['Capacity','3.2 Cu. Ft.'],['Annual Energy Consumption','215 Kilowatt Hours Per Year']]);
  assert.equal(fridge.category,'refrigerator');
  assert.deepEqual(fridge.specs,{capacity:3.2,annual:215});
  const washer = listing('Top Load Washer', [['Water Usage','14 gal/cycle'],['Annual Energy Use','180 kWh']]);
  assert.equal(washer.category,'washer');
  assert.deepEqual(washer.specs,{water:14,annual:180});
  const air = listing('Room Air Purifier', [['Smoke CADR','201 CFM'],['Floor Area','1,000 Square Feet']]);
  assert.equal(air.category,'air-cleaner');
  assert.deepEqual(air.specs,{cadr:201,area:1000});
  const paper = listing('White Copy Paper, Letter, 20 lb, 92 Bright, 500 Sheets');
  assert.equal(paper.category,'copy-paper');
  assert.deepEqual(paper.specs,{weightLb:20,brightness:92,sheetCount:500});
});

test('ambiguous, stale, hovered or conflicting listings cannot be saved', () => {
  const title = 'LED Light Bulb';
  for (const name of ['Gaming monitor arm', 'Air purifier replacement filter', 'Baby monitor',
    'Washing machine hose','Refrigerator LED light bulb','Screen protector for portable monitor',
    'Air purifier and mini fridge','Pressure washer','Monitor stand for gaming','Washing machine cleaner','Air purifier filter replacement']) {
    assert.equal(discover(name,deviceRows,baseAsin), null, name);
  }
  for (const rows of [deviceRows.slice(1), ...[
    ['ASIN',secondAsin], ['Brand','Other'], ['Model Number','Different'], ['UPC','invalid'],
  ].map(row => [...deviceRows,row as Row])]) {
    assert.ok('issue' in discover(title,rows,baseAsin)!);
  }
  assert.ok('issue' in discover(title,deviceRows,baseAsin,true)!);
  assert.ok('issue' in discover(title,deviceRows,secondAsin)!);
  const partial = discover(title,[['ASIN',baseAsin]],baseAsin);
  assert.ok(partial && 'product' in partial && !canSave(partial.product));
  const bulb = listing(title, [['Wattage','60 W equivalent'],['Brightness','800 lm'],['Brightness','1000 lm']]);
  assert.deepEqual(bulb.specs, {count:1});
  assert.equal(listing(title,[['Wattage','60 W'],['Incandescent Wattage Equivalent','60 Watts']]).specs.watts,undefined);
  assert.equal(listing('27-inch Monitor with adjustable stand and low power mode').category,'monitor');
  assert.ok('issue' in discover('Air purifier 2-pack',deviceRows,baseAsin)!);
  assert.deepEqual(listing('Washing Machine',[['Water Usage','10 gallons'],['Energy Consumption','100 kWh'],['Capacity','8 kg']]).specs,{});
});

test('pending observations deduplicate, enrich missing data and reject conflicting updates', () => {
  const p = listing('Gaming monitor', [['Screen Size','27 inches']]);
  const first = reconcile(undefined, {...p,barcode:''}, 'first');
  assert.ok(typeof first === 'object');
  assert.equal(first.status,'pending');
  assert.equal(first.source,'amazon-us');
  const second = reconcile(first,{...p,specs:{watts:25}},'second');
  assert.ok(typeof second === 'object');
  assert.equal(second.barcode,identity.barcode);
  assert.deepEqual(second.specs,{inches:27,watts:25});
  assert.equal(reconcile(second,p,'repeat'),'unchanged');
  assert.equal(reconcile(second,{...p,model:'another'},'third'),'conflict');
  assert.equal(reconcile(second,{...p,specs:{watts:35}},'third'),'conflict');
  assert.equal(reconcile(second,{...p,category:'washer'},'third'),'conflict');
  assert.equal(second.savedAt,'second');
  for (const invalid of [{asin:'bad'},{barcode:'123'},{category:'toString'},{specs:{watts:-1}},{specs:{value:'free text'}},{specs:{annualCost:22}}]) {
    assert.equal(validProduct({...p,...invalid}),false);
  }
});

test('LED preview uses actual power, scores separately and grades before rounding', () => {
  const lamp = (watts:string,lumens:string) => listing('LED bulb, 60W equivalent', [
    ['Brightness',lumens + ' lm'],['Wattage',watts],
  ]);
  const estimate = ledEstimate(lamp('9 W','800'));
  assert.equal(estimate?.score,42);
  assert.equal(estimate?.grade,'D');
  assert.equal(estimate?.efficacy.toFixed(1),'88.9');
  for (const [min,grade,below] of [[85,'D','E'],[110,'C','D'],[135,'B','C'],[160,'A','B']] as const) {
    assert.equal(ledEstimate(lamp('10 W',String(min * 10)))?.grade,grade);
    assert.equal(ledEstimate(lamp('10 W',String(min * 10 - 0.1)))?.grade,below);
  }
  assert.equal(ledEstimate(lamp('4 W','880'))?.score,100);
  assert.equal(ledEstimate(lamp('60 W equivalent','800')),null);
  assert.equal(ledEstimate(lamp('0 W','800')),null);
  assert.equal(ledEstimate(lamp('9 W','0')),null);
  assert.equal(ledEstimate(listing('LED bulb',[['Wattage','9 W'],['Brightness','800 lm'],['Brightness','1100 lm']])),null);
  assert.equal(ledEstimate({...lamp('9 W','800'),category:'monitor'}),null);
});

test('every documented category is recognized, measurable, saveable and covered by the submission schema', () => {
  const samples = JSON.parse(readFileSync(new URL('category-cases.json',import.meta.url),'utf8'));
  const api = JSON.parse(readFileSync(new URL('../openapi.json',import.meta.url),'utf8')).components.schemas;
  const ids = Object.keys(categories);
  const doc = readFileSync(new URL('../docs/supported-categories.md',import.meta.url),'utf8');
  const documented = [...doc.matchAll(/^\| [^|]+ \| `([a-z-]+)` \|/gm)].map(m => m[1]);
  assert.deepEqual(documented.sort(),[...ids].sort());
  assert.ok(doc.includes('**' + ids.length + ' 类**'));
  assert.deepEqual(samples.map(([key]:string[]) => key),ids);
  assert.deepEqual(api.Identity.properties.category.enum,ids);
  assert.deepEqual(api.Observation.properties.specs.propertyNames.enum,['weightLb','brightness','sheetCount',...Object.keys(metrics)]);
  for (const [id,title,label,value,key,n] of samples) {
    const found = discover(title,[['asin',baseAsin],['brand','Example'],['model','123'],[label,value],['Account','Private']],baseAsin);
    assert.ok(found && 'product' in found,title);
    assert.equal(found.category,id,title);
    assert.equal(found.product.specs[key],n,title);
    assert.ok(validProduct(found.product),title);
    assert.doesNotMatch(JSON.stringify(found.product),/Private|grade|score/);
    assert.ok(describeProduct(found.product).length,title);
    assert.ok('issue' in discover(title,deviceRows,secondAsin)!,title);
  }
});

test('recognizes custom and Hall effect keyboards without accepting accessories or mixed variants', () => {
  const title = 'Keychron K2 HE Wireless Magnetic Hall Effect Custom Keyboard 75% Layout';
  const rows:Row[] = [['ASIN',baseAsin],['Brand','Keychron'],['Model Name','K2 HE']];
  const board = discover(title,rows,baseAsin);
  assert.ok(board && 'product' in board && validProduct(board.product));
  assert.equal(board.category,'keyboard');
  assert.equal(board.product.model,'K2 HE');
  assert.ok('issue' in discover(title,rows,secondAsin)!);
  assert.ok('issue' in discover(title,[...rows,['Model Name','K2 Pro']],baseAsin)!);
  const numbered = discover(title,[...rows,['Item model number','K2H-01']],baseAsin);
  assert.ok(numbered && 'product' in numbered && numbered.product.model==='K2H-01');
  for (const name of [title+', 2.4 GHz/Bluetooth/Type-C, QMK Launcher, Rapid Trigger Gateron Magnetic Switch for Mac Windows Linux',
    'Wireless Hall-Effect Keyboard','Hot-Swappable Keyboard','Gaming TKL Keyboard','Wireless 75% Keyboard']) {
    assert.equal(listing(name).category,'keyboard',name);
  }
  for (const name of ['Case for '+title, 'Keycaps for '+title, 'Hall Effect Keyboard Switches',
    'Custom Keyboard PCB', '75% Keyboard & Mouse Combo', 'Wireless MIDI Keyboard', 'Custom Keyboard Piano']) {
    assert.equal(discover(name,rows,baseAsin),null,name);
  }
});

test('daily goods and electronics reject parts, misleading units, mixed products and ambiguous details', () => {
  for (const title of ['USB cable for iPhone 15','Bathroom faucet aerator','Shower head hose','Showerhead combo',
    'Replacement filter for dehumidifier','Trash bag dispenser','Computer mouse pad','Gaming keyboard and mouse',
    'Case for laptop','iPhone 15 Pro Max case','MacBook Air 13 inch sleeve','Tablet stand','Laptop charger for Dell',
    'Headphone ear pads','Toothbrush replacement heads','Shampoo and conditioner','Baby wipes dispenser',
    'Toilet paper holder','Paper towel rack','Dishwasher cleaner tablets','Water bottle lid','Air fryer liners',
    'Screen protector for iPad','Samsung TV wall mount','Printer ink cartridge','Dog shampoo dispenser','Mouse trap','AA battery charger']) {
    assert.equal(discover(title,deviceRows,baseAsin),null,title);
  }
  assert.equal(listing('Logitech POP ICON', [['Item Type Name','Computer Mouse']]).category,'mouse');
  assert.equal(listing('Dishwasher detergent pods').category,'dishwasher-detergent');
  assert.equal(listing('Wireless mouse for Laptop').category,'mouse');
  assert.equal(listing('Kitchen trash bags',[['Capacity','13 gallons']]).specs.gallons,13);
  assert.equal(listing('Dehumidifier',[['Capacity','30 Pints per Day']]).specs.pints,30);
  assert.equal(listing('Dehumidifier',[['Capacity','30 Pints']]).specs.pints,undefined);
  assert.equal(listing('Window AC',[['CEER','12.5']]).specs.ceer,12.5);
  assert.equal(listing('Shampoo',[['Net weight','12 fl oz']]).specs.grams,undefined);
  assert.equal(listing('Power bank',[['Battery capacity','1,000 mAh max']]).specs.mah,undefined);
  assert.equal(listing('Trash bags',[['Post-consumer recycled fiber','85%']]).specs.pcr,undefined);
  assert.equal(listing('Paper towels',[['Post-consumer recycled plastic','85%']]).specs.pcr,undefined);
  assert.equal(listing('Shampoo',[['Unit Count','12.5 Count']]).specs.count,undefined);
  assert.equal(listing('Shampoo',[['Volume','16 ounces']]).specs.volume,undefined);
});

test('post-consumer scoring excludes packaging, vague claims and unresolved conflicts', () => {
  const paper = (rows:Row[]) => listing('100% recycled toilet paper',rows);
  for (const rows of [[],[['Recycled Content','80%']], [['Packaging post-consumer content','90%']],
    [['Post-consumer content','up to 80%']], [['Post-consumer content','101%']],
    [['Post-consumer content','80%'],['Post-consumer recycled fiber','60%']]] as Row[][]) {
    assert.ok(listingIndicator(paper(rows))?.missing);
  }
  for (const [n,g] of [[0,'E'],[19.9,'E'],[20,'D'],[40,'C'],[60,'B'],[80,'A'],[100,'A']] as const) {
    const product = paper([['Post-consumer recycled content',n+'%']]);
    const result = listingIndicator(product);
    assert.ok(result && 'grade' in result);
    assert.equal(result.grade,g);
    assert.equal(result.score,Math.round(n));
    assert.ok(describeProduct(product).includes('Post-consumer content '+n+' %'));
    assert.equal(listingIndicator({...product,category:'shampoo'}),null);
  }
});

test('fixture scoring uses distinct baseline flows and never guesses from conflicting or absent units', () => {
  for (const [name,flow,score,grade] of [['Showerhead',2.5,0,'E'],['Showerhead',2,40,'C'],
    ['Showerhead',1.5,80,'A'],['Bathroom sink faucet',1.5,64,'B'],['Bathroom sink faucet',1,100,'A']] as const) {
    const result = listingIndicator(listing(name,[['Flow Rate',flow+' gpm']]));
    assert.ok(result && 'grade' in result);
    assert.equal(result.score,score);
    assert.equal(result.grade,grade);
  }
  for (const rows of [[],[['Flow Rate','1.5']], [['Flow Rate','0.02 gpm']], [['Flow Rate','1.5–2 gpm']],
    [['Flow Rate','1.5 gpm'],['Max Flow Rate','2 gpm']]] as Row[][]) {
    assert.ok(listingIndicator(listing('Showerhead',rows))?.missing);
  }
});

test('air efficiency respects the PM2.5 bins and requires a reviewed source in the side panel', () => {
  for (const [cad,minimum] of [[30,4.4],[99.9,4.4],[100,5.4],[149.9,5.4],[150,5.6],[600,5.6]]) {
    assert.deepEqual(airEfficiency(cad,minimum),{minimum,grade:'C',score:50});
    assert.equal(airEfficiency(cad,minimum-0.01),null);
    assert.equal(airEfficiency(cad,minimum*2)?.score,100);
  }
  assert.equal(airEfficiency(29,10),null);
  assert.equal(airEfficiency(601,10),null);
  assert.equal(airEfficiency(200,NaN),null);
  assert.equal(airEfficiency(283,8.4)?.grade,'B');
  const energy = {id:'1',dataset:'gaa3-swy6',updated:'2026-12-25',metrics:[],air:{pm25:283,ief:8.4}};
  const air = listing('Room air purifier');
  for (const state of ['pending','conflict','rejected'] as const) {
    assert.equal(reviewedAirScore(air,{state,energy}),null);
  }
  assert.equal(reviewedAirScore(air,{state:'verified',energy:{...energy,dataset:'other'}}),null);
  assert.equal(reviewedAirScore(air,{state:'verified',energy:null}),null);
  assert.equal(reviewedAirScore(listing('Monitor'),{state:'verified',energy}),null);
});

test('material composition requires the complete product claim and corroborates explicit PCR rows', () => {
  const material: Row = ['Material','75% Post‑Consumer Recycled Paper'];
  assert.equal(listing('Paper towels',[material]).specs.pcr,75);
  assert.equal(listing('Trash bags',[['Material Type','25% post-consumer recycled plastic']]).specs.pcr,25);
  assert.equal(listing('Trash bags',[material]).specs.pcr,undefined);
  assert.equal(listing('Paper towels',[material,['Post-consumer content','60%']]).specs.pcr,undefined);
  for (const value of ['100% recycled paper','up to 90% post-consumer fiber','75% post-consumer fiber packaging']) {
    assert.equal(listing('Facial tissues',[['Material',value]]).specs.pcr,undefined);
  }
  assert.equal(listing('Bluetooth mouse compatible with laptops and tablets').category,'mouse');
  assert.equal(discover('Protective case compatible with iPad',deviceRows,baseAsin),null);
});

test('new everyday categories distinguish consumables and appliances from parts, blends and bundles',()=>{
  for (const name of ['Cat litter box','Cat litter scoop','Dog poop bag dispenser','Pet shampoo brush',
    'Replacement filters for reverse osmosis system','Water heater element','Aluminum foil pans',
    'Bath towel rack','Shoe rack','Running shoe laces','Bed pillow protector','Water dispenser pump',
    'Jeans and T-shirt bundle','Thermostat cover','RO system replacement filters','CPU water cooler',
    'Hand towel holder','Dish sponge holder','Shampoo for dogs and human body wash']) {
    assert.equal(discover(name,deviceRows,baseAsin),null,name);
  }
  assert.equal(listing('Carpet shampoo').category,'carpet-cleaner');
  assert.equal(listing('Dog shampoo').category,'pet-shampoo');
  assert.equal(listing('Travel laptop backpack').category,'backpack');
  assert.equal(discover('Laptop with wireless mouse',deviceRows,baseAsin),null);
  const fabric = (value:string) => listing('Crew neck T-Shirt',[['Fabric Type',value]]).specs;
  assert.deepEqual(fabric('65% cotton / 35% recycled polyester'),{cotton:65,polyester:35,count:1});
  for (const value of ['80% cotton, 50% polyester','Lining: 100% cotton','80% cotton and more','Cotton blend','50-100% cotton']) {
    assert.deepEqual(fabric(value),{count:1});
  }
  assert.equal(validProduct({...listing('Jeans'),specs:{cotton:95,polyester:10}}),false);
  assert.deepEqual(listing('Jeans',[['Material','100% Cotton'],['Fabric Type','100% Nylon']]).specs,{count:1});
});

test('only normalized environmental claims from listing fields survive, without private text',()=>{
  const claims = detectClaims('Private brand T-shirt, 100% Recycled Cotton, Eco-Friendly',
    [['Brand','Carbon neutral'],['Material','100% recycled cotton'],['Packaging','Plastic-free']],
    ['Biodegradable','Carbon neutral','Not GOTS certified','GRS certified','NO ENERGY STAR','Not compostable']);
  assert.deepEqual(claims.map(c=>c.kind),['recycled-cotton','eco','plastic-free-packaging','biodegradable','neutral','grs']);
  assert.equal(claims[0].percent,100);
  assert.equal(claims[0].location,'Title');
  assert.doesNotMatch(JSON.stringify(claims),/Private|brand|T-shirt/);
  assert.deepEqual(detectClaims('Recyclable. No recycled content. Non-biodegradable.',[['Account','Eco-friendly']]),[]);
  assert.equal(detectClaims('Plastic-free packaging',[])[0].kind,'plastic-free-packaging');
  assert.equal(detectClaims('Packaging made from 50% recycled plastic',[])[0].kind,'recycled-packaging');
  assert.equal(detectClaims('Product',[['Post-consumer recycled content','40%']])[0].percent,40);
  assert.deepEqual(assessClaims(claims,{asin:baseAsin,category:'t-shirt'}).map(c=>c.status),
    ['Listing only','Insufficient evidence','Listing only','Insufficient evidence','Insufficient evidence','Listing only']);
});

test('identity verification alone, mismatched scope, expired or conflicting evidence cannot verify a claim',()=>{
  const now = Date.parse('2026-12-25T12:00:00Z');
  const evidence: ReviewedClaim = {kind:'recycled-polyester',tier:'manufacturer',percent:80,url:'https://manufacturer.example/sku',checkedAt:new Date(now).toISOString()};
  const check = (title:string,record:ReviewedClaim[]=[],state:Receipt['state']='verified') =>
    assessClaims(detectClaims(title,[]),{asin:baseAsin,category:'leggings',receipt:{state,energy:null,evidence:record}},now)[0];
  const item = '80% recycled polyester leggings';
  const mismatch = detectClaims(item,[],[],{cotton:90,polyester:10});
  assert.ok(mismatch[0].ambiguous);
  assert.equal(check(item).status,'Listing only');
  assert.equal(check(item,[evidence]).status,'Verified');
  assert.equal(check(item,[evidence]).source?.url,evidence.url);
  for (const state of ['pending','rejected','conflict'] as const) assert.notEqual(check(item,[evidence],state).status,'Verified');
  for (const change of [{percent:90},{url:'javascript:void(0)'},{url:'https://www.amazon.com/dp/ZZTEST0001'},
    {checkedAt:'bogus'},{checkedAt:new Date(now+60000).toISOString()},{checkedAt:new Date(now-90*86400000).toISOString()}]) {
    assert.equal(check(item,[{...evidence,...change}]).status,'Insufficient evidence');
  }
  for (const name of ['80% recycled cotton','Recycled polyester','Recycled polyester lining 80%',
    '80% recycled polyester, 90% recycled polyester','80% recycled polyester packaging']) {
    assert.notEqual(check(name,[evidence]).status,'Verified',name);
  }
  const packaging: ReviewedClaim = {kind:'plastic-free-packaging',tier:'manufacturer',url:evidence.url,checkedAt:evidence.checkedAt};
  assert.equal(check('Plastic-free',[packaging]).status,'Listing only');
  assert.equal(check('Plastic-free packaging',[packaging]).status,'Verified');
  assert.equal(check('Plastic-free packaging. Packaging is not plastic-free.',[packaging]).status,'Insufficient evidence');
  assert.deepEqual(detectClaims('0% recycled material',[]),[]);
  assert.equal(check('Eco friendly',[packaging]).status,'Insufficient evidence');
});

test('paper catalog and ENERGY STAR evidence are limited to the exact metric, variant and dataset',()=>{
  const energy = {id:'555',dataset:'gaa3-swy6',updated:'2026-12-24',metrics:[]};
  const receipt: Receipt = {state:'verified',energy};
  const green = detectClaims('ENERGY STAR air purifier, carbon-neutral',[]);
  const result = assessClaims(green,{asin:baseAsin,category:'air-cleaner',receipt});
  assert.equal(result.find(r=>r.claim.kind==='energy-star')?.status,'Verified');
  assert.equal(result.find(r=>r.claim.kind==='neutral')?.status,'Insufficient evidence');
  assert.ok(assessClaims(green,{asin:baseAsin,category:'monitor',receipt}).every(r=>r.status!=='Verified'));
  const claim = detectClaims('40% post-consumer recycled fiber',[]);
  const data = {asin:baseAsin,product:{asin:baseAsin},evidence:{status:'verified',metrics:[{
    metric:'post-consumer-fiber',status:'verified',checkedAt:new Date().toISOString(),value:{min:40,max:40},
    sources:[{title:'Fiber record',url:'https://manufacturer.example/fiber',tier:'manufacturer'}],
  }]}} as AnalysisResponse;
  const check = () => assessClaims(claim,{asin:baseAsin,category:'copy-paper',analysis:data})[0];
  assert.equal(check().status,'Verified');
  data.product!.asin=secondAsin;
  assert.equal(check().status,'Listing only');
  data.product!.asin=baseAsin;
  const metric=data.evidence!.metrics[0];
  metric.sources[0].tier='listing';
  assert.equal(check().status,'Insufficient evidence');
  metric.sources[0].tier='certification';
  metric.value!.min=30;
  assert.equal(check().status,'Insufficient evidence');
  metric.value!.min=40;
  metric.status='withdrawn';
  assert.equal(check().status,'Insufficient evidence');
});

const epa:PublicIndex = JSON.parse(readFileSync('extension/epa.json','utf8'));
const asOf = Date.parse(epa.snapshot);
const waterProduct:Product = {asin:baseAsin,category:'bath-faucet',brand:'Moen',model:'84216',barcode:'',specs:{flow:1.2}};

test('packaged EPA references require intact model, scope, version, date and comparable specifications',()=>{
  const get = (p:Partial<Product>)=>localCandidate(epa,{...waterProduct,...p},asOf);
  assert.equal(get({})?.detail,'1.2 gpm');
  assert.equal(get({brand:'MOEN',barcode:'026508295632'})?.kind,'watersense');
  for (const patch of [{model:'84216-A'},{brand:'Other'},{category:'showerhead' as const},{specs:{flow:1.5}},{barcode:'689122023021'}])
    assert.equal(get(patch),undefined);
  assert.equal(localCandidate(epa,waterProduct,asOf-1),undefined);
  assert.equal(localCandidate(epa,waterProduct,asOf+30*86400000),undefined);
  assert.equal(localCandidate({...epa,version:'0.0.0'},waterProduct,asOf),undefined);
  const soap:Product = {...waterProduct,category:'laundry-detergent',brand:'ECOS',model:'',barcode:'749174095367',specs:{}};
  assert.equal(localCandidate(epa,soap,asOf)?.kind,'safer-choice');
  assert.equal(localCandidate(epa,{...soap,barcode:'749174095368'},asOf),undefined);
  assert.equal(localCandidate(epa,{...soap,category:'dish-soap'},asOf),undefined);
});

test('pending EPA matches are separate from scores and only reviewed evidence can supersede them',()=>{
  const candidate = localCandidate(epa,waterProduct,asOf)!;
  const context = {asin:baseAsin,category:waterProduct.category,candidate};
  const claims = detectClaims('WaterSense bathroom faucet, eco-friendly',[]);
  const initial = claimDisplay(claims,context,asOf);
  assert.deepEqual(initial.candidate,candidate);
  assert.equal(initial.checks.length,1);
  assert.equal(initial.checks[0].status,'Insufficient evidence');
  assert.equal(claimDisplay([],{...context,offline:true},asOf).candidate,candidate);
  assert.equal(claimDisplay([],{...context,receipt:{state:'verified',energy:null}},asOf).candidate,candidate);
  assert.equal(claimDisplay(claims,{...context,receipt:{state:'conflict',energy:null}},asOf).candidate,undefined);
  const evidence:ReviewedClaim = {kind:'watersense',tier:'certification',url:'https://test.example/record',checkedAt:epa.snapshot};
  for (const page of [claims,[]]) {
    const match = claimDisplay(page,{...context,receipt:{state:'verified',energy:null,evidence:[evidence]}},asOf);
    assert.equal(match.candidate,undefined);
    assert.equal(match.checks[0].status,'Verified');
    assert.equal(match.checks[0].source?.url,evidence.url);
  }
  assert.equal(claimDisplay([],context,asOf+30*86400000).candidate,undefined);
});

test('all bundled EPA records resolve to a fixed EPA destination without ASINs or review metadata',()=>{
  assert.ok(Object.keys(epa.items).length>1000);
  for (const [key,[detail,codes]] of Object.entries(epa.items)) {
    const [category,id,model] = JSON.parse(key);
    const product:Product = {...waterProduct,category,brand:model?id:'Example',model:model??'',barcode:model?codes?.split(' ')[0]??'':id,
      specs:detail.endsWith(' gpm')?{flow:parseFloat(detail)}:detail.endsWith(' zones')?{zones:parseFloat(detail)}:{}};
    const record = localCandidate(epa,product,asOf);
    assert.ok(record,key);
    assert.match(record.url,/^https:\/\/(?:lookforwatersense|www)\.epa\.gov\//);
    assert.doesNotMatch(JSON.stringify(record),/B00ECO1001|checkedAt|reviewer|note":/);
  }
});

test('product preview uses listing names and binds the US Apple report to the exact product',()=>{
  const name = 'Apple AirPods Pro 3 Wireless Earbuds with Active Noise Cancellation, Bluetooth Headphones, Spatial Audio, USB-C Charging';
  const rows:Row[] = [['ASIN',baseAsin],['Brand','Apple'],['Item Model Number','MFHP4LL/A']];
  const result = discover(name,rows,baseAsin);
  assert.ok(result && 'product' in result);
  const p = result.product;
  assert.equal(p.category,'headphones');
  assert.equal(listingPreview(name,p).title,'Apple AirPods Pro 3');
  assert.equal(listingPreview(name,p).report,'airpods-pro-3');
  assert.equal(discover('Apple AirPods Pro 3',rows,baseAsin)?.category,'headphones');
  assert.equal(discover('Apple AirPods Pro 3 with MagSafe Charging Case',rows,baseAsin)?.category,'headphones');
  for (const other of ['AirPods Pro 2','AirPods Pro 3 (Renewed)','AirPods Pro 3 bundle','Apple AirPods Pro 30'])
    assert.equal(listingPreview(other,p).report,undefined);
  for (const patch of [{brand:'Other'},{model:'MFHP4LL/B'},{model:''},{category:'speaker' as const}])
    assert.equal(listingPreview(name,{...p,...patch}).report,undefined);
  for (const accessory of ['Case for Apple AirPods Pro 3','AirPods Pro 3 silicone case','AirPods Pro 3 replacement ear tips',
    'AirPods Pro 3 ear hooks','Charging Case for AirPods Pro 3','AirPods Pro 3 protective cover'])
    assert.equal(discover(accessory,rows,baseAsin),null,accessory);
  assert.equal(listingPreview('  Example   Bluetooth\nHeadphones  ',p).title,'Example Bluetooth Headphones');
  assert.equal(listingPreview('x'.repeat(500)).title.length,220);
  assert.doesNotMatch(JSON.stringify(p),/AirPods|image|title|report/);
});

test('heart-rate features do not turn earbuds into a display or an accessory',()=>{
  const title = 'Beats Powerbeats Pro 2 Earbuds, HR Monitor, 45H Battery - Quick Sand';
  const category = (name:string,type='')=>discover(name,[['asin',baseAsin],['item type name',type]],baseAsin)?.category;
  assert.equal(category(title),'headphones');
  assert.equal(category(title+' Active Noise Cancelling, IPX4 Sweat & Water Resistant, Secure-Fit Earhooks, Works with Apple & Android Devices'),'headphones');
  assert.equal(category('Wireless Earbuds with Heart Rate Monitor'),'headphones');
  assert.equal(category('Secure-Fit Earhooks for Powerbeats Pro 2 Earbuds'),undefined);
  assert.equal(category('Replacement Earhooks for '+title),undefined);
  assert.equal(category('Portable HR Monitor'),undefined);
  assert.equal(category('27 inch Gaming Monitor'),'monitor');
  assert.equal(category(title,'Computer Monitor'),undefined);
});

test('preview only accepts direct Amazon product image assets',()=>{
  const good = 'https://m.media-amazon.com/images/I/71Y%2Bz._AC_SX679_.jpg';
  assert.equal(imageURL(good),good);
  assert.ok(imageURL('https://images-na.ssl-images-amazon.com/images/I/TEST.png'));
  for (const bad of [good+'?tracking=123',good+'#other',good.replace('https:','http:'),good.replace('/I/','/ads/'),
      good.replace('amazon.com','amazon.com.example'),good.replace('m.media','user@m.media'),
      good.replace('jpg','svg'),'data:image/png;base64,xxx','javascript:alert(1)'])
    assert.equal(imageURL(bad),undefined,bad);
});

test('Pico follows a single grade only and unknown preferences fall back to Pico', () => {
  assert.deepEqual(['balanced','nature','pico',null,'unknown'].map(appearance),
    ['balanced','nature','pico','pico','pico']);
  const grades = ['A','B','C','D','E'] as const;
  assert.deepEqual(grades.map(g=>gradePose(g)),['joy','smile','wilt','worry','ash']);
  for (const grade of grades) assert.equal(gradePose(grade,true),'thinking');
});

test('Pico brand exports match the bundled drawings without external dependencies', () => {
  for (const pose of poses) {
    const svg = picoSvg(pose);
    assert.doesNotMatch(svg,/<script|href=|url\(/i);
    assert.equal(readFileSync(new URL('../docs/brand/pico/'+pose+'.svg',import.meta.url),'utf8').trim(),svg);
  }
});
