import { blank, gtin, validate, type Draft, type Product, type Revision } from './model';
import { seeds } from './seeds';
import { latestAir, syncAir } from './air';
import { airPreview, listings, saveListing } from './listings';

const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers });
}
const error = (status: number, message: string) => json({ error: message }, status);

interface Row { payload: string; revision: number; saved_at: string }
function revision(row: Row): Revision {
  const { gtin: _normalized, ...draft } = JSON.parse(row.payload);
  return { draft, version: row.revision, savedAt: row.saved_at };
}

async function catalog(db: D1Database): Promise<Product[]> {
  const items = new Map(seeds.map(item => [item.draft.asin, item]));
  const rows = await db.prepare('SELECT * FROM current_review ORDER BY saved_at DESC, asin').all<Row>();
  for (const row of rows.results) {
    const item = revision(row);
    const { asin } = item.draft;
    items.set(asin, { ...item, research: items.get(asin)?.research ?? null });
  }
  return [...items.values()];
}

function parseDraft(raw: unknown): Draft | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const result = blank();
  for (const key of Object.keys(result) as (keyof Draft)[]) {
    const value = (raw as Record<string, unknown>)[key];
    if (key === 'web' || key === 'extension') {
      if (typeof value !== 'boolean') return null;
      result[key] = value;
    } else {
      if (typeof value !== 'string' || value.length > (key === 'note' || key.endsWith('Url') || key === 'source' || key === 'permission' ? 2048 : 200)) return null;
      Object.assign(result, { [key]: value.trim() });
    }
  }
  result.asin = result.asin.toUpperCase();
  return result;
}

async function save(request: Request, db: D1Database) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return error(415, 'Send JSON.');
  const length = Number(request.headers.get('content-length'));
  if (!length || length > 32768) return error(413, 'Send a review of up to 32 KiB.');
  const body = await request.json<{ draft?: unknown; version?: number }>().catch(() => null);
  const d = parseDraft(body?.draft);
  const version = body?.version;
  if (!d || typeof version !== 'number' || !Number.isSafeInteger(version) || version < -1) return error(400, 'Invalid review.');
  const issue = validate(d);
  if (issue) return error(400, issue);
  // -1 creates a new listing. Version 0 is reserved for the read-only research sample.
  const seed = seeds.some(item => item.draft.asin === d.asin);
  if (version === -1 && seed) return error(409, 'ASIN already exists. Open its review instead.');
  if (version === 0 && !seed) return error(409, 'Unknown sample.');
  const previous = Math.max(0, version);
  const savedAt = new Date().toISOString();
  const barcode = gtin(d.barcode);
  // One statement checks both the previous version and verified barcode conflicts.
  const result = await db.prepare(`
    INSERT INTO review_revision (asin, revision, saved_at, payload)
    SELECT ?1, ?2 + 1, ?3, ?4
    WHERE COALESCE((SELECT MAX(revision) FROM review_revision WHERE asin = ?1), 0) = ?2
      AND NOT EXISTS (
        SELECT 1 FROM current_review WHERE asin <> ?1
        AND json_extract(payload, '$.decision') = 'verified'
        AND json_extract(payload, '$.gtin') = ?5
        AND (lower(json_extract(payload, '$.brand')) <> lower(?6)
          OR lower(json_extract(payload, '$.mpn')) <> lower(?7)
          OR json_extract(payload, '$.sheets') <> ?8)
      )
  `).bind(d.asin, previous, savedAt, JSON.stringify({ ...d, gtin: barcode }),
    d.decision === 'verified' ? barcode : null, d.brand, d.mpn, d.sheets).run();
  if (!result.meta.changes) return error(409, 'ASIN already saved or barcode conflicts with a verified model or pack. Check the catalog and reload.');
  return json({ draft: d, version: previous + 1, savedAt });
}

export default {
  async fetch(request: Request, env: ReviewEnv) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    // Read-only official records. Extension requests never carry listing identifiers.
    if (url.href === 'http://127.0.0.1:8792/api/extension-air' && request.method === 'GET'
      && request.headers.get('X-EcoPick-Air') === '1'
      && (!origin || /^chrome-extension:\/\/[a-p]{32}$/.test(origin))) {
      try {
        return json(await latestAir(env.REVIEWS));
      } catch {
        return error(503, 'Air cleaner snapshot unavailable.');
      }
    }
    const preview = /^\/api\/air-preview\/([A-Z0-9]{10})$/.exec(url.pathname);
    if (preview && url.origin === 'http://127.0.0.1:8792' && request.method === 'GET'
      && origin === 'http://127.0.0.1:8791') {
      const result = json(await airPreview(env.REVIEWS, preview[1]).catch(() => null));
      result.headers.set('Access-Control-Allow-Origin', origin);
      return result;
    }
    if (url.origin !== 'http://127.0.0.1:8792' || request.headers.get('X-EcoPick-Review') !== '1'
      || (origin && origin !== url.origin) || (request.method !== 'GET' && origin !== url.origin)) {
      return error(403, 'Local review only.');
    }
    try {
      if (url.pathname === '/api/air-listings') {
        if (request.method === 'GET') return json(await listings(env.REVIEWS));
        if (request.method === 'POST') {
          const saved = await saveListing(env.REVIEWS, request);
          if (!saved) return error(400, 'Check the ASIN, model and barcode.');
          if (saved === 'conflict') return error(409, 'A newer observation exists. Reload before saving.');
          return json(saved);
        }
      }
      if (url.pathname === '/api/air') {
        if (request.method === 'GET') return json(await latestAir(env.REVIEWS));
        if (request.method === 'POST') {
          try {
            return json(await syncAir(env.REVIEWS));
          } catch (err) {
            console.error('ENERGY STAR sync failed', err);
            return error(502, 'Could not refresh ENERGY STAR. Check your connection and retry. Previous data is preserved.');
          }
        }
      }
      if (url.pathname === '/api/products') {
        if (request.method === 'GET') return json(await catalog(env.REVIEWS));
        if (request.method === 'POST') return await save(request, env.REVIEWS);
      }
      const match = /^\/api\/history\/([A-Z0-9]{10})$/.exec(url.pathname);
      if (match && request.method === 'GET') {
        const rows = await env.REVIEWS.prepare('SELECT * FROM review_revision WHERE asin = ? ORDER BY revision DESC LIMIT 50')
          .bind(match[1]).all<Row>();
        return json(rows.results.map(revision));
      }
      return error(404, 'Unknown review endpoint.');
    } catch {
      return error(500, 'Local review database unavailable. Check the migration and retry.');
    }
  },
} satisfies ExportedHandler<ReviewEnv>;
