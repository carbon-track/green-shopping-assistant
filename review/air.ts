import { gtin } from './model';

import { metrics, recordsUrl, type Raw, type AirModel, type AirSnapshot } from './air-model';

const metadataUrl = 'https://data.energystar.gov/api/views/gaa3-swy6';
type SnapshotRow = { source_updated: number; fetched_at: string; sha256: string; payload: string };

function invalid(): never {
  throw new Error('Incomplete or unexpected ENERGY STAR data.');
}

// Keep the original UPC field. Never infer missing leading digits or expand wildcard models.
export function parseAir(payload: string, count?: number): AirModel[] {
  const rows: Raw[] = JSON.parse(payload);
  if (!Array.isArray(rows) || !rows.length || (count !== undefined && count !== rows.length)) invalid();
  const ids = new Set<string>();
  const owners = new Map<string, Set<string>>();
  const models: AirModel[] = [];
  for (const r of rows) {
    if (!r || ![r.pd_id, r.brand_name, r.model_name, r.model_number, r.markets, r.date_certified]
      .every(value => typeof value === 'string' && value.trim())
      || !/^\d{7}$/.test(r.pd_id) || ids.has(r.pd_id)
      || !/^\d{4}-\d{2}-\d{2}T/.test(r.date_certified) || !Number.isFinite(Date.parse(r.date_certified))
      || (r.upc !== undefined && typeof r.upc !== 'string')
      || metrics.some(k => typeof r[k] !== 'string' || !/^\d+(\.\d+)?$/.test(r[k]) || !Number.isFinite(Number(r[k])))) invalid();
    ids.add(r.pd_id);
    const codes = [...new Set((r.upc ?? '').split(';').map(v => gtin(v.trim())).filter(v => v !== null))];
    const identity = JSON.stringify([r.brand_name.trim().toLowerCase(), r.model_number.trim().toLowerCase()]);
    for (const code of codes) {
      const names = owners.get(code) ?? new Set<string>();
      names.add(identity);
      owners.set(code, names);
    }
    if (r.markets.split(',').some(market => market.trim() === 'United States')) {
      models.push({ ...r, codes, conflicts: [] });
    }
  }
  if (!models.length) invalid();
  // Non-US rows can still expose a barcode collision.
  for (const model of models) model.conflicts = model.codes.filter(code => owners.get(code)!.size > 1);
  return models;
}

export async function latestAir(db: D1Database): Promise<AirSnapshot | null> {
  const row = await db.prepare('SELECT * FROM air_source WHERE id = 1').first<SnapshotRow>();
  if (!row) return null;
  return { models: parseAir(row.payload), total: JSON.parse(row.payload).length, fetchedAt: row.fetched_at,
    updatedAt: new Date(row.source_updated * 1000).toISOString(), sha256: row.sha256 };
}

async function read(url: string, request: typeof fetch) {
  const response = await request(url, { redirect: 'manual', signal: AbortSignal.timeout(25000) });
  if (response.status !== 200) throw new Error('Source unavailable.');
  const text = await response.text();
  if (new TextEncoder().encode(text).length > 1500000) invalid();
  return text;
}

export async function syncAir(db: D1Database, request = fetch) {
  const fetchedAt = new Date().toISOString();
  const [metadata, payload] = await Promise.all([
    read(metadataUrl, request), read(recordsUrl + '?$limit=50000', request),
  ]);
  const meta = JSON.parse(metadata);
  const count = Number(meta.columns?.find((c: {fieldName: string}) => c.fieldName === 'pd_id')?.cachedContents?.count);
  if (meta.id !== 'gaa3-swy6' || !Number.isSafeInteger(meta.rowsUpdatedAt) || meta.rowsUpdatedAt <= 0
    || !Number.isFinite(new Date(meta.rowsUpdatedAt * 1000).getTime()) || !Number.isSafeInteger(count) || count >= 50000) invalid();
  parseAir(payload, count);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
  const hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
  const saved = await db.prepare(`
    INSERT INTO air_source (id, source_updated, fetched_at, sha256, payload) VALUES (1, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET source_updated=excluded.source_updated, fetched_at=excluded.fetched_at,
      sha256=excluded.sha256, payload=excluded.payload
    WHERE excluded.source_updated >= air_source.source_updated AND excluded.fetched_at >= air_source.fetched_at
  `).bind(meta.rowsUpdatedAt, fetchedAt, hash, payload).run();
  if (!saved.meta.changes) throw new Error('Superseded snapshot.');
  return latestAir(db);
}
