import { latestAir } from './air';
import { matchAir, type Listing } from './matching';
import { gtin } from './model';
import type { AirPreview } from './air-model';

// Historical observations only. Never pin an official ID or approve a listing here.
const samples: Listing[] = [
  { asin: 'B0BN2LZ9JH', brand: 'BLUEAIR', model: '3332111100', barcode: '689122023021',
    source: 'https://www.amazon.com/dp/B0BN2LZ9JH', checked_at: '2026-12-12', version: 0 },
  { asin: 'B08KPJCDN6', brand: 'Blueair', model: '3131000000', barcode: '689122023182',
    source: 'https://device.report/blueair/3131000000', checked_at: '2026-12-12', version: 0 },
  { asin: 'B08R794ZMX', brand: 'LEVOIT', model: 'Core 400S', barcode: '810043373685',
    source: 'https://device.report/levoit/core-400s', checked_at: '2026-12-12', version: 0 },
];

export async function listings(db: D1Database) {
  const map = new Map(samples.map(s => [s.asin, s]));
  const rows = await db.prepare(`SELECT l.* FROM air_listing l WHERE version =
    (SELECT max(version) FROM air_listing h WHERE h.asin = l.asin)`).all<Listing>();
  for (const row of rows.results) map.set(row.asin, row);
  return [...map.values()];
}

export async function saveListing(db: D1Database, request: Request) {
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json'
    || !request.headers.has('Content-Length') || !(Number(request.headers.get('Content-Length')) <= 4096)) return null;
  const input = await request.json<Listing>().catch(() => null);
  if (!input || ![input.asin,input.brand,input.model,input.barcode].every(x => typeof x === 'string' && x.length <= 120)
    || !/^[A-Z0-9]{10}$/.test(input.asin) || !Number.isSafeInteger(input.version) || input.version < 0) return null;
  const brand = input.brand.trim(), model = input.model.trim(), barcode = input.barcode.trim();
  if ((!model && !barcode) || (barcode && !gtin(barcode))) return null;
  const checked = new Date().toISOString();
  const result = await db.prepare(`INSERT INTO air_listing (asin, version, checked_at, brand, model, barcode)
    SELECT ?1, ?2+1, ?3, ?4, ?5, ?6
    WHERE COALESCE((SELECT MAX(version) FROM air_listing WHERE asin=?1),0)=?2`)
    .bind(input.asin,input.version,checked,brand,model,barcode).run();
  if (!result.meta.changes) return 'conflict';
  return { asin: input.asin, version: input.version + 1, checked_at: checked, brand, model, barcode };
}

// Local preview gets a narrow view of a single candidate, never raw observations.
export async function airPreview(db: D1Database, asin: string): Promise<AirPreview | null> {
  const entry = (await listings(db)).find(s => s.asin === asin);
  if (!entry) return null;
  const snapshot = await latestAir(db);
  if (!snapshot || Date.now() - Date.parse(snapshot.fetchedAt) >= 86400000) return null;
  const { status, candidates } = matchAir(entry, snapshot.models);
  if (status !== 'candidate') return null;
  const m = candidates[0];
  return { asin, id: m.pd_id, brand: m.brand_name, model: m.model_number,
    area: m.room_size_sq_ft, annual: m.annual_energy_use_kwh_yr, ief: m.integrated_energy_factor_cfm_w,
    updated: snapshot.updatedAt.slice(0,10), observed: entry.checked_at.slice(0,10) };
}
