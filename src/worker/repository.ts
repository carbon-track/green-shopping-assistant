import type { ExampleProduct } from '../shared/contracts';
import type { ListingRecord, ScoringProfile } from './domain';

export type ImportListing = Omit<ListingRecord, 'revisionId'>;
export type CatalogSource = 'approved' | 'synthetic';

export interface CatalogImport {
  source: CatalogSource;
  expectedGeneration: string | null;
  profile: ScoringProfile;
  listings: ImportListing[];
  examples: ExampleProduct[];
}

export interface Catalog {
  generation: string;
  source: CatalogSource;
  profile: ScoringProfile;
  records: readonly ListingRecord[];
}

interface CatalogHead {
  id: string;
  source: CatalogSource;
  profile_json: string;
}

interface ListingRow {
  payload_json: string;
  fiber_json: string;
  packaging_json: string;
  offer_json: string | null;
}

const encoder = new TextEncoder();

async function digest(value: unknown): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', encoder.encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function getHead(db: D1Database): Promise<CatalogHead | null> {
  return db.prepare(`
    SELECT generation.id, generation.source, generation.profile_json
    FROM catalog_head AS head
    JOIN catalog_generation AS generation ON generation.id = head.generation_id
    WHERE head.singleton = 1
  `).first<CatalogHead>();
}

export async function loadCatalog(db: D1Database): Promise<Catalog | null> {
  const head = await getHead(db);
  if (!head) return null;

  const rows = await db.prepare(`
    SELECT listing.payload_json,
           product.evidence_json AS fiber_json,
           listing.packaging_evidence_json AS packaging_json,
           offer.payload_json AS offer_json
    FROM catalog_listing AS listing
    JOIN catalog_product AS product
      ON product.generation_id = listing.generation_id AND product.id = listing.product_id
    LEFT JOIN catalog_offer AS offer
      ON offer.generation_id = listing.generation_id AND offer.asin = listing.asin
    WHERE listing.generation_id = ?
    ORDER BY listing.asin
  `).bind(head.id).all<ListingRow>();

  return {
    generation: head.id,
    source: head.source,
    profile: JSON.parse(head.profile_json) as ScoringProfile,
    records: rows.results.map((row) => ({
      ...JSON.parse(row.payload_json) as Omit<ListingRecord, 'fiber' | 'packaging' | 'offer'>,
      fiber: JSON.parse(row.fiber_json) as ListingRecord['fiber'],
      packaging: JSON.parse(row.packaging_json) as ListingRecord['packaging'],
      offer: row.offer_json ? JSON.parse(row.offer_json) as ListingRecord['offer'] : null,
    })),
  };
}

export async function loadExamples(db: D1Database, generation: string): Promise<ExampleProduct[]> {
  const rows = await db.prepare(`
    SELECT asin, label AS title
    FROM catalog_example
    WHERE generation_id = ?
    ORDER BY ordinal
  `).bind(generation).all<ExampleProduct>();
  return rows.results;
}

export type PublishResult =
  | { state: 'published' | 'unchanged'; generation: string }
  | { state: 'conflict' | 'profile-conflict'; generation: string | null };

export async function publishCatalog(db: D1Database, input: CatalogImport, now: number): Promise<PublishResult> {
  const { source, expectedGeneration, profile, examples } = input;
  const listings = [...input.listings].sort((first, second) => first.asin.localeCompare(second.asin, 'en'));
  const generation = await digest({ source, profile, listings, examples });
  const current = (await getHead(db))?.id ?? null;
  if (current === generation) return { state: 'unchanged', generation };
  if (current !== expectedGeneration) return { state: 'conflict', generation: current };

  const profileJson = JSON.stringify(profile);
  const previousProfile = await db.prepare(`
    SELECT payload_json FROM scoring_profile WHERE id = ? AND version = ?
  `).bind(profile.id, profile.version).first<string>('payload_json');
  if (previousProfile !== null && previousProfile !== profileJson) {
    return { state: 'profile-conflict', generation: current };
  }
  const priorGeneration = await db.prepare(`SELECT id FROM catalog_generation WHERE id = ?`)
    .bind(generation).first<string>('id');
  if (priorGeneration) return { state: 'conflict', generation: current };

  const products = new Map<string, ListingRecord['fiber']>();
  const rows = await Promise.all(listings.map(async ({ fiber, packaging, offer, ...listing }) => {
    products.set(listing.standardProductId, fiber);
    const revisionId = await digest({
      profile: { id: profile.id, version: profile.version },
      listing: listing.id,
      standardProductId: listing.standardProductId,
      specs: listing.specs,
      fiber,
      packaging,
    });
    return { asin: listing.asin, standardProductId: listing.standardProductId, payload: { ...listing, revisionId }, packaging, offer };
  }));
  const productRows = Array.from(products, ([id, fiber]) => ({ id, fiber }));
  const listingJson = JSON.stringify(rows);
  const matchesHead = `EXISTS (SELECT 1 FROM catalog_head WHERE singleton = 1 AND generation_id IS ?)`;
  const results = await db.batch([
    db.prepare(`
      INSERT INTO scoring_profile (id, version, payload_json)
      SELECT ?, ?, ? WHERE ${matchesHead}
      ON CONFLICT(id, version) DO NOTHING
    `).bind(profile.id, profile.version, profileJson, expectedGeneration),
    db.prepare(`
      INSERT INTO catalog_generation (id, source, created_at_ms, profile_id, profile_version, profile_json)
      SELECT ?, ?, ?, ?, ?, ? WHERE ${matchesHead}
    `).bind(generation, source, now, profile.id, profile.version, profileJson, expectedGeneration),
    db.prepare(`
      INSERT INTO catalog_product (generation_id, id, evidence_json)
      SELECT ?, item.value ->> '$.id', item.value -> '$.fiber'
      FROM json_each(?) AS item WHERE ${matchesHead}
    `).bind(generation, JSON.stringify(productRows), expectedGeneration),
    db.prepare(`
      INSERT INTO catalog_listing (generation_id, asin, product_id, payload_json, packaging_evidence_json)
      SELECT ?, item.value ->> '$.asin', item.value ->> '$.standardProductId',
             item.value -> '$.payload', item.value -> '$.packaging'
      FROM json_each(?) AS item WHERE ${matchesHead}
    `).bind(generation, listingJson, expectedGeneration),
    db.prepare(`
      INSERT INTO catalog_offer (generation_id, asin, payload_json)
      SELECT ?, item.value ->> '$.asin', item.value -> '$.offer'
      FROM json_each(?) AS item WHERE json_type(item.value, '$.offer') = 'object' AND ${matchesHead}
    `).bind(generation, listingJson, expectedGeneration),
    db.prepare(`
      INSERT INTO catalog_example (generation_id, ordinal, asin, label)
      SELECT ?, item.key, item.value ->> '$.asin', item.value ->> '$.title'
      FROM json_each(?) AS item WHERE ${matchesHead}
    `).bind(generation, JSON.stringify(examples), expectedGeneration),
    db.prepare(`UPDATE catalog_head SET generation_id = ? WHERE singleton = 1 AND generation_id IS ?`)
      .bind(generation, expectedGeneration),
  ]);

  if (results.at(-1)?.meta.changes === 1) return { state: 'published', generation };
  const latest = (await getHead(db))?.id ?? null;
  return latest === generation ? { state: 'unchanged', generation } : { state: 'conflict', generation: latest };
}
