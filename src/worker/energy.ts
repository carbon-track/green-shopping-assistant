import { gtin } from '../../review/model';
import type { Product } from '../shared/products';
import { datasets, type EnergyCategory, type EnergyMatch } from '../shared/submissions';

// Only these fixed messages may be shown to authenticated reviewers.
export class EnergySourceError extends Error {}

type Entry = Pick<EnergyMatch,'id'|'metrics'|'air'> & { brand: string; model: string };
type Bucket = Record<string, Entry>;
type Raw = Record<string, string>;
const normalize = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

function metrics(row: Raw, category: EnergyCategory) {
  const values: string[] = [];
  function add(value: string, unit: string) {
    if (typeof value === 'string' && /^\d+(\.\d+)?$/.test(value) && Number.isFinite(Number(value))) {
      values.push(Number(value) + ' ' + unit);
    }
  }
  if (category !== 'monitor') add(row.annual_energy_use_kwh_yr, 'kWh/year');
  if (category === 'air-cleaner') {
    add(row.room_size_sq_ft, 'ft²');
    add(row.smoke_free_clean_air_delivery, 'cfm smoke CADR');
  }
  if (category === 'monitor') {
    add(row.monitorAnnual115V, 'kWh/year at 115 V');
    add(row.screen_size_inches, 'in');
    add(row.on_mode_power_watts, 'W on mode');
  }
  if (category === 'washer') add(row.annual_water_use_gallons_yr, 'gal/year');
  return values;
}

// Build the index from the complete public dataset, never querying EPA with shopping data.
export function buildIndex(rows: Raw[], category: EnergyCategory) {
  const codes = new Map<string, Entry | null>();
  const models = new Set<string>();
  const duplicates = new Set<string>();
  const ids = new Set<string>();
  for (const row of rows) {
    if (!row || ![row.brand_name,row.model_number,row.markets,row.pd_id].every(s => typeof s === 'string' && s.trim())
      || !/^\d+$/.test(row.pd_id) || ids.has(row.pd_id)) throw new EnergySourceError('Invalid ENERGY STAR record.');
    ids.add(row.pd_id);
    const brand = normalize(row.brand_name);
    const model = normalize(row.model_number);
    const key = JSON.stringify([brand,model]);
    const eligible = row.markets.split(',').some(m => m.trim() === 'United States')
      && !/[*#]/.test(model) && (category !== 'monitor' || /^(?:computer )?monitor$/i.test(row.display_type))
      && (category !== 'washer' || !/dryer|laundry center/i.test(row.special_type));
    if (eligible) {
      if (models.has(key)) duplicates.add(key);
      models.add(key);
    }
    const entry: Entry | null = eligible ? {brand,model,id:row.pd_id,metrics:metrics(row,category)} : null;
    const pm25 = row.pm25_cadr;
    const ief = row.integrated_energy_factor_cfm_w;
    if (entry && category === 'air-cleaner' && [pm25,ief].every(value =>
      typeof value === 'string' && /^\d+(\.\d+)?$/.test(value) && Number.isFinite(Number(value)) && Number(value) > 0)) {
      entry.air = {pm25:Number(pm25),ief:Number(ief)};
    }
    for (const code of new Set((row.upc ?? '').split(';').map(s => gtin(s.trim())))) {
      if (code) codes.set(code, codes.has(code) ? null : entry);
    }
  }
  const index: Bucket = {};
  for (const [code, entry] of codes) {
    if (entry && !duplicates.has(JSON.stringify([entry.brand,entry.model]))) index[code] = entry;
  }
  if (!Object.keys(index).length) throw new EnergySourceError('No unique US barcodes in the source.');
  return index;
}

export async function syncEnergy(db: D1Database, category: EnergyCategory, request = fetch, token?: string) {
  const dataset = datasets[category];
  const fetched = Date.now();
  async function read(path: string) {
    const source = path.startsWith('api/') ? 'metadata' : 'records';
    const response = await request('https://data.energystar.gov/' + path, {
      headers: token ? {'X-App-Token':token} : undefined,
      // The deployed compatibility date predates fetch_redirect_error. Never forward the app token.
      redirect:'manual', signal: AbortSignal.timeout(30000),
    }).catch(() => { throw new EnergySourceError(`Could not reach ENERGY STAR ${source}.`); });
    if (response.status !== 200) throw new EnergySourceError(`ENERGY STAR ${source} returned HTTP ${response.status}.`);
    return response.json().catch(() => { throw new EnergySourceError(`Invalid ENERGY STAR ${source} response.`); });
  }
  // Column statistics in the metadata can lag behind the current dataset.
  // Compare the ordered download with a direct row count from the same resource.
  const resource = 'resource/' + dataset + '.json';
  const [metadata, rows, totals] = await Promise.all([
    read('api/views/' + dataset),
    read(resource + '?$limit=50000&$order=pd_id'),
    read(resource + '?$select=count(*)%20as%20total'),
  ]) as [{id:string; rowsUpdatedAt:number; columns?:{name:string;fieldName:string}[]}, Raw[], {total:string}[]];
  const count = Number(totals?.[0]?.total);
  const updated = metadata.rowsUpdatedAt;
  if (metadata.id !== dataset || !Number.isSafeInteger(updated) || updated <= 0 || updated * 1000 > Date.now() + 60000) {
    throw new EnergySourceError('Invalid ENERGY STAR source metadata.');
  }
  if (!Array.isArray(rows) || !Number.isSafeInteger(count) || count <= 0 || count >= 50000 || rows.length !== count) {
    throw new EnergySourceError(`Incomplete ENERGY STAR dataset. Received ${Array.isArray(rows) ? rows.length : 0} of ${count} records.`);
  }
  if (category === 'monitor') {
    // Use the official column label to distinguish measured annual use from the allowed maximum.
    const annual = metadata.columns?.find(c =>
      /^Monitor Total Energy Consumption at 115 Volts \(kWh\/yr\)$/i.test(c.name))?.fieldName;
    if (annual) for (const row of rows) row.monitorAnnual115V = row[annual];
  }
  const index = buildIndex(rows,category);
  const buckets = Array.from({length:10}, (): Bucket => ({}));
  for (const [code,entry] of Object.entries(index)) buckets[Number(code.slice(-1))][code] = entry;
  const saved = await db.batch(buckets.map((bucket,i) => db.prepare(`
    INSERT INTO energy_bucket(category,bucket,updated,fetched,payload) VALUES(?,?,?,?,?)
    ON CONFLICT(category,bucket) DO UPDATE SET updated=excluded.updated,fetched=excluded.fetched,payload=excluded.payload
    WHERE excluded.updated >= energy_bucket.updated AND excluded.fetched >= energy_bucket.fetched
  `).bind(category,String(i),updated,fetched,JSON.stringify(bucket))));
  if (!saved[0].meta.changes) throw new Error('Superseded snapshot');
  return {category,count,matchedCodes:Object.keys(index).length};
}

export async function energyMatch(db: D1Database, p: Product): Promise<EnergyMatch | null> {
  const code = gtin(p.barcode);
  if (!code || !p.brand || !p.model || !Object.hasOwn(datasets,p.category)) return null;
  const row = await db.prepare('SELECT updated,fetched,payload FROM energy_bucket WHERE category=? AND bucket=?')
    .bind(p.category,code.slice(-1)).first<{updated:number; fetched:number; payload:string}>();
  if (!row || row.fetched > Date.now() || Date.now() - row.fetched >= 86400000) return null;
  const item = (JSON.parse(row.payload) as Bucket)[code];
  if (!item || item.brand !== normalize(p.brand) || item.model !== normalize(p.model)) return null;
  return {id:item.id, dataset:datasets[p.category as EnergyCategory], updated:new Date(row.updated*1000).toISOString().slice(0,10),
    metrics:item.metrics, ...(item.air && p.category === 'air-cleaner' ? {air:item.air} : {})};
}
