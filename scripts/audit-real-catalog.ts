import './load-env';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { AMAZON_US, COPY_PAPER, type AnalysisResponse, type EvidenceSource, type Grade } from '../src/shared/contracts';
import { analyze, PROVISIONAL_PAPER_PROFILE, type EvidenceRecord, type ListingRecord } from '../src/worker/domain';
import { parseCatalogImport } from '../src/worker/validation';

interface Claim {
  value: number;
  sources: string[];
}

interface Product {
  asin: string;
  title: string;
  brand: string;
  mpn: string;
  sheetCount: number;
  brightness: number;
  fiber: Claim | null;
  packaging: Claim | null;
  expected: { grade: Grade; min: number; max: number } | null;
}

interface Data {
  checkedAt: string;
  sources: Record<string, EvidenceSource>;
  products: Product[];
}

const endpoint = 'http://127.0.0.1:8789/api/v1';
const data = JSON.parse(await readFile(new URL('../docs/acceptance/amazon-us-letter-catalog.json', import.meta.url), 'utf8')) as Data;
const now = Date.now();
const catalogFile = new URL('../.dev.vars', import.meta.url);
const devVars = await readFile(catalogFile, 'utf8').catch(() => '');
const key = process.env.ECOPICK_LOCAL_ADMIN_API_KEY
  ?? devVars.match(/^ADMIN_API_KEY\s*=\s*([^\r\n]+)$/m)?.[1]?.trim().replace(/^(['"])(.*)\1$/, '$2');
assert.ok(key, 'Set the local import key in .dev.vars.');

function evidence(claim: Claim | null, scope: 'mpn' | 'asin', scopeId: string): EvidenceRecord | null {
  if (!claim) return null;
  const sources = claim.sources.map((id) => {
    assert.ok(data.sources[id], `Missing source: ${id}`);
    return data.sources[id];
  });
  return {
    status: 'verified',
    value: { min: claim.value, max: claim.value },
    checkedAt: data.checkedAt,
    sources,
    review: { reviewer: 'EcoPick desk review 2026-11-26', scope, scopeId },
  };
}

const listings = data.products.map((product) => ({
  id: `ecopick:acceptance:${product.asin.toLowerCase()}`,
  asin: product.asin,
  title: product.title,
  productIdentity: { brand: product.brand, mpn: product.mpn },
  category: COPY_PAPER,
  specs: { size: 'letter', weightLb: 20, brightness: product.brightness, sheetCount: product.sheetCount },
  surfaces: ['web', 'extension'],
  fiber: evidence(product.fiber, 'mpn', product.mpn),
  packaging: evidence(product.packaging, 'asin', product.asin),
  offer: null,
  link: null,
}));
const healthResponse = await fetch(`${endpoint}/health`);
assert.ok(healthResponse.ok, 'Start isolated Wrangler dev on loopback port 8789.');
const health = await healthResponse.json() as { mode: string; generation: string | null; catalogSource: string | null };
assert.equal(health.mode, 'staging');
assert.ok(health.catalogSource === null || health.catalogSource === 'synthetic', 'The audit requires an isolated local database.');

// The synthetic deployment marker keeps this research catalog out of production. The evidence rows carry real sources.
const payload = { source: 'synthetic', expectedGeneration: health.generation, profile: PROVISIONAL_PAPER_PROFILE, listings, examples: [] };
const imported = await fetch(`${endpoint}/admin/catalog/import`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
  body: JSON.stringify(payload),
});
assert.ok(imported.ok, `Local catalog import failed (${imported.status}): ${await imported.text()}`);

const request = (asin: string) => ({ marketplace: AMAZON_US, asin, surface: 'web' as const });
async function lookup(asin: string) {
  const response = await fetch(`${endpoint}/analyses`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request(asin)),
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  return await response.json() as AnalysisResponse;
}

const observed = [];
for (const product of data.products) {
  const result = await lookup(product.asin);
  assert.equal(result.product?.asin, product.asin);
  assert.equal(result.specs?.sheetCount, product.sheetCount);
  assert.equal(result.specs?.brightness, product.brightness);
  assert.equal(result.product?.price, null);
  assert.equal(result.product?.productUrl, null);
  for (const candidate of result.recommendations) {
    assert.equal(candidate.product.price, null);
    assert.equal(candidate.product.productUrl, null);
    assert.equal(candidate.premiumPer500Cents, null);
    assert.equal(candidate.highPremium, false);
  }
  if (product.asin === 'B00154Z0L4') {
    assert.deepEqual(result.recommendations.map(item => item.product.asin), ['B000GLU6AW', 'B009ZMP31K']);
  }
  if (product.expected) {
    const { grade, min, max } = product.expected;
    assert.equal(result.state, 'rated');
    assert.equal(result.rating?.grade, grade);
    assert.deepEqual(result.rating?.score, { min, max });
    assert.equal(result.rating?.provisional, true);
    const publishedSources = product.fiber?.sources.map((id) => data.sources[id])
      .filter(({ tier }) => tier !== 'listing').map(({ url }) => url);
    assert.deepEqual(result.evidence?.metrics[0]?.sources.map(({ url }) => url), publishedSources);
  } else {
    assert.equal(result.state, 'insufficient-evidence');
    assert.equal(result.rating, null);
  }
  observed.push({ asin: product.asin, grade: result.rating?.grade ?? null, score: result.rating?.score ?? null, coverage: result.evidence?.coverage });
}

const times: number[] = [];
for (let index = 0; index < 100; index++) {
  const start = performance.now();
  const item = data.products[index % data.products.length];
  assert.equal((await lookup(item.asin)).product?.asin, item.asin);
  times.push(performance.now() - start);
}
times.sort((left, right) => left - right);
assert.ok(times[94] < 2000, 'Loopback p95 should be below two seconds.');

// Fictional prices are confined to process memory; the D1 research catalog contains no offers.
const dayMs = 24 * 60 * 60 * 1000;
const base = 'B00U0377LW';
const lowerPremium = 'B000GLU6AW';
const higherPremium = 'B009ZMP31K';
const testCents = new Map([[base, 4000], [lowerPremium, 8500], [higherPremium, 1075]]);
const normalized = parseCatalogImport(payload, now);
const primaryAspen = normalized.listings.find(({ asin }) => asin === 'B00154Z0L4');
const alternateAspen = normalized.listings.find(({ asin }) => asin === 'B009R5JB0E');
assert.ok(primaryAspen && alternateAspen);
assert.equal(primaryAspen.standardProductId, alternateAspen.standardProductId);
const simulation = normalized.listings.map((listing): ListingRecord => {
  const totalCents = testCents.get(listing.asin);
  return {
    ...listing,
    revisionId: `acceptance:${listing.asin}`,
    offer: totalCents === undefined ? null : {
      currency: 'USD', totalCents, available: true, eligible: true, surfaces: ['web'],
      checkedAt: new Date(now - 60_000).toISOString(),
    },
  };
});
const compare = (asin: string, records = simulation) => analyze({ request: request(asin), now, records, profile: normalized.profile });
const compared = compare(base);
assert.deepEqual(compared.recommendations.map(({ product, highPremium, premiumPer500Cents, comparison }) => (
  [product.asin, highPremium, premiumPer500Cents, comparison]
)), [[lowerPremium, false, 50, 'higher'], [higherPremium, true, 275, 'higher']]);
const stale = simulation.map((item) => item.asin === lowerPremium && item.offer
  ? { ...item, offer: { ...item.offer, checkedAt: new Date(now - dayMs).toISOString() } }
  : item);
const afterExpiry = compare(base, stale).recommendations;
assert.deepEqual(afterExpiry.map(({ product }) => product.asin), [lowerPremium, higherPremium]);
assert.equal(afterExpiry[0]?.product.price, null);
assert.equal(afterExpiry[0]?.premiumPer500Cents, null);
assert.deepEqual(compare('B072FVQNWM').recommendations, []);

console.log(JSON.stringify({
  records: observed,
  ratingCount: observed.filter(({ grade }) => grade !== null).length,
  realOffers: 0,
  loopback: { samples: times.length, p95Ms: Math.round(times[94]) },
  simulatedOfferOrder: [lowerPremium, higherPremium],
  stalePriceHidden: lowerPremium,
  partiallyVerifiedReferencesExcluded: true,
}, null, 2));
