import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeAsin, parseAmazonProductUrl } from '../src/shared/amazon';
import { AMAZON_US, COPY_PAPER, type AnalysisRequest } from '../src/shared/contracts';
import {
  analyze,
  PAPER_PROFILE_V1,
  PROVISIONAL_PAPER_PROFILE,
  type EvidenceRecord,
  type ListingRecord,
} from '../src/worker/domain';

const NOW = Date.parse('2026-11-26T12:00:00Z');
const CHECKED = '2026-11-26T11:00:00Z';
const PRODUCT_ASIN = 'B000000001';
const PAPER = { size: 'letter', weightLb: 20, brightness: 96, sheetCount: 500 };

function verified(min: number, max = min): EvidenceRecord {
  return {
    status: 'verified',
    value: { min, max },
    checkedAt: CHECKED,
    sources: [{ title: 'Specific model data sheet', url: 'https://example.org/spec', tier: 'manufacturer' }],
  };
}

function listing(asin: string, overrides: Partial<ListingRecord> = {}): ListingRecord {
  return {
    asin,
    id: `listing-${asin}`,
    standardProductId: `product-${asin}`,
    title: `Test copy paper ${asin}`,
    revisionId: `revision-${asin}`,
    category: COPY_PAPER,
    specs: PAPER,
    surfaces: ['web', 'extension'],
    fiber: verified(100),
    packaging: verified(0),
    offer: {
      currency: 'USD', totalCents: 800, checkedAt: CHECKED, available: true, eligible: true,
      surfaces: ['web', 'extension'],
    },
    link: { url: `https://www.amazon.com/dp/${asin}?tag=approved`, surfaces: ['web'] },
    ...overrides,
  };
}

function result(records: ListingRecord[], options: Partial<AnalysisRequest> = {}) {
  return analyze({
    request: { asin: PRODUCT_ASIN, marketplace: AMAZON_US, surface: 'web', ...options },
    now: NOW,
    profile: PROVISIONAL_PAPER_PROFILE,
    records,
  });
}

test('normalizes identity from direct US Amazon product URLs only', () => {
  assert.deepEqual(parseAmazonProductUrl('https://www.amazon.com/Copy-Paper/dp/b000000001/ref=x?tag=t#variant'), {
    ok: true,
    marketplace: AMAZON_US,
    asin: PRODUCT_ASIN,
    canonicalUrl: `https://www.amazon.com/dp/${PRODUCT_ASIN}`,
  });
  assert.deepEqual(parseAmazonProductUrl(`https://amazon.com/gp/product/${PRODUCT_ASIN}`),
    parseAmazonProductUrl(`https://amazon.com/gp/aw/d/${PRODUCT_ASIN}`));
  for (const url of [
    `https://amazon.com.example.org/dp/${PRODUCT_ASIN}`, `https://www.amazon.co.uk/dp/${PRODUCT_ASIN}`,
    'https://a.co/d/test', `https://www.amazon.com/s?k=/dp/${PRODUCT_ASIN}`,
    `http://www.amazon.com/dp/${PRODUCT_ASIN}`, `https://user@www.amazon.com/dp/${PRODUCT_ASIN}`,
    `https://www.amazon.com:444/dp/${PRODUCT_ASIN}`,
  ]) assert.equal(parseAmazonProductUrl(url).ok, false, url);
  assert.equal(normalizeAsin(' b000000001 '), PRODUCT_ASIN);
  assert.equal(normalizeAsin('ß12345678'), null);
});

test('separates missing wrap from confirmed plastic and shows auditable lower and upper scores', () => {
  const fiber = verified(30);
  const plastic = result([listing(PRODUCT_ASIN, { fiber, packaging: verified(0) })]);
  const unknown = result([listing(PRODUCT_ASIN, { fiber, packaging: null })]);
  const plasticFree = result([listing(PRODUCT_ASIN, { fiber, packaging: verified(100) })]);
  assert.deepEqual(plastic.rating?.score, { min: 24, max: 24 });
  assert.deepEqual(unknown.rating?.score, { min: 24, max: 44 });
  assert.deepEqual(plasticFree.rating?.score, { min: 44, max: 44 });
  assert.equal(unknown.rating?.grade, 'D');
  assert.equal(unknown.rating?.upperGrade, 'C');
  assert.equal(unknown.evidence?.coverage, 0.8);
  assert.equal(unknown.evidence?.status, 'partial');
  assert.equal(plastic.evidence?.coverage, 1);
  assert.equal(unknown.evidence?.metrics[1]?.status, 'missing');
  assert.equal(plastic.evidence?.metrics[1]?.status, 'verified');
  assert.deepEqual(result([listing(PRODUCT_ASIN, { fiber: verified(30, 50), packaging: null })]).rating?.score,
    { min: 24, max: 60 });
});

test('stops rating on conflicts and withholds expired, withdrawn, or listing-only fiber evidence', () => {
  const conflict = result([listing(PRODUCT_ASIN, { packaging: { ...verified(0), status: 'conflicted' } })]);
  assert.equal(conflict.state, 'insufficient-evidence');
  assert.equal(conflict.evidence?.status, 'under-review');
  assert.equal(conflict.rating, null);

  const expired = result([listing(PRODUCT_ASIN, {
    fiber: { ...verified(30), checkedAt: '2026-08-28T12:00:00.000Z' },
  })]);
  assert.equal(expired.evidence?.metrics[0]?.status, 'expired');
  assert.equal(expired.rating, null);

  const withdrawn = result([listing(PRODUCT_ASIN, { fiber: { ...verified(30), status: 'withdrawn' } })]);
  assert.equal(withdrawn.evidence?.metrics[0]?.status, 'withdrawn');
  assert.equal(withdrawn.rating, null);

  const listingOnly = result([listing(PRODUCT_ASIN, {
    fiber: { ...verified(30), sources: [{ title: 'Product page', url: 'https://www.amazon.com/dp/B000000001', tier: 'listing' }] },
  })]);
  assert.equal(listingOnly.evidence?.metrics[0]?.status, 'missing');
  assert.deepEqual(listingOnly.evidence?.metrics[0]?.sources, []);
  assert.equal(listingOnly.rating, null);
});

test('requires a higher lower-bound grade and labels touching and overlapping ranges as uncertain', () => {
  const current = listing(PRODUCT_ASIN, { fiber: verified(30, 50), packaging: null });
  const touching = listing('B000000002', { fiber: verified(75) });
  const overlap = listing('B000000003', { fiber: verified(50), packaging: null });
  const higher = listing('B000000004', { fiber: verified(76) });
  const same = listing('B000000005', { fiber: verified(30) });
  const recommendations = result([current, touching, overlap, higher, same]).recommendations;
  assert.deepEqual(recommendations.map(({ product, comparison }) => [product.asin, comparison]), [
    ['B000000002', 'overlap'], ['B000000003', 'overlap'], ['B000000004', 'higher'],
  ]);
});

test('ranks using exact fractions, applies strict price guards, and deduplicates alternative models', () => {
  const currentOffer = { ...listing(PRODUCT_ASIN).offer!, totalCents: 400 };
  const current = listing(PRODUCT_ASIN, { fiber: verified(30), offer: currentOffer });
  const expensive = listing('B000000002', { offer: { ...currentOffer, totalCents: 601 } });
  const equalToGuard = listing('B000000003', { offer: { ...currentOffer, totalCents: 600 } });
  const fractions = { ...PAPER, sheetCount: 1_500 };
  const roundedHigher = listing('B000000004', { specs: fractions, offer: { ...currentOffer, totalCents: 1_000 } });
  const roundedLower = listing('B000000005', { specs: fractions, offer: { ...currentOffer, totalCents: 999 } });
  const duplicate = listing('B000000006', { standardProductId: roundedLower.standardProductId, offer: { ...currentOffer, totalCents: 450 } });
  const differentWeight = listing('B000000007', { specs: { ...PAPER, weightLb: 24 }, offer: currentOffer });
  const lowLight = listing('B000000008', { specs: { ...PAPER, brightness: 91 }, offer: currentOffer });

  const recommendations = result([
    current, expensive, equalToGuard, roundedHigher, roundedLower, duplicate, differentWeight, lowLight,
  ]).recommendations;
  assert.deepEqual(recommendations.map(({ product, highPremium }) => [product.asin, highPremium]), [
    ['B000000005', false], ['B000000004', false], ['B000000003', false],
  ]);
  assert.equal(recommendations[0]?.product.price?.per500Cents, recommendations[1]?.product.price?.per500Cents);
  assert.equal(result([current, expensive]).recommendations[0]?.highPremium, true);
});

test('isolates authorized commercial data and outbound links by surface and suppresses stale offers', () => {
  const selected = listing(PRODUCT_ASIN, { fiber: verified(30) });
  const webOnly = listing('B000000002', { offer: { ...selected.offer!, surfaces: ['web'] } });
  const stale = listing('B000000003', { offer: { ...selected.offer!, checkedAt: '2026-11-25T12:00:00.000Z' } });
  const both = listing('B000000004', { specs: { ...PAPER, brightness: 92, sheetCount: 1_000 } });
  const web = result([selected, webOnly, stale, both]);
  const extension = result([selected, webOnly, stale, both], { surface: 'extension' });
  assert.deepEqual(web.recommendations.map(({ product }) => product.asin), [both.asin, webOnly.asin]);
  assert.equal(web.recommendations[0]?.product.productUrl, both.link?.url);
  assert.deepEqual(extension.recommendations.map(({ product }) => product.asin), [both.asin]);
  assert.equal(extension.recommendations[0]?.product.productUrl, null);
  assert.equal(extension.product?.productUrl, null);
  assert.equal(result([{ ...selected, offer: null }, both]).recommendations.length, 0);
});

test('distinguishes unidentified URLs, unsupported categories, and same-spec references for unindexed items', () => {
  const options = { hints: { category: COPY_PAPER, specs: PAPER } } as const;
  const fallback = listing('B000000002');
  const web = result([fallback], options);
  const extension = result([fallback], { ...options, surface: 'extension' });
  const unsupported = result([listing(PRODUCT_ASIN, { category: 'other' }), fallback]);
  const incompleteCandidate = listing('B000000003', { fiber: verified(100), packaging: null });
  const insufficient = result([listing(PRODUCT_ASIN, { fiber: null }), fallback, incompleteCandidate]);
  assert.equal(web.state, 'unrecognized');
  assert.equal(web.recommendations.length, 0);
  assert.equal(extension.state, 'unindexed');
  assert.equal(extension.rating, null);
  assert.equal(extension.recommendations[0]?.comparison, 'reference');
  assert.equal(extension.recommendations[0]?.premiumPer500Cents, null);
  assert.equal(unsupported.state, 'unsupported-category');
  assert.equal(unsupported.recommendations.length, 0);
  assert.equal(insufficient.recommendations[0]?.comparison, 'reference');
  assert.deepEqual(insufficient.recommendations.map(({ product }) => product.asin), [fallback.asin]);
});

test('rule 1.0.0 grades follow the recycled-fiber anchors in algorithm_log.md', () => {
  const grade = (pcr: number, packaging: number | null) => analyze({
    request: { asin: PRODUCT_ASIN, marketplace: AMAZON_US, surface: 'web' },
    now: NOW,
    profile: PAPER_PROFILE_V1,
    records: [listing(PRODUCT_ASIN, { fiber: verified(pcr), packaging: packaging === null ? null : verified(packaging) })],
  }).rating?.grade;
  // Packaging alone never lifts virgin-fiber paper out of E.
  assert.equal(grade(0, 100), 'E');
  assert.equal(grade(10, null), 'E');
  assert.equal(grade(10, 100), 'D');
  assert.equal(grade(29, null), 'D');
  // 30% post-consumer fiber is the EPA CPG and Green Seal GS-7 minimum.
  assert.equal(grade(30, 0), 'C');
  assert.equal(grade(30, null), 'C');
  assert.equal(grade(40, 100), 'B');
  assert.equal(grade(50, null), 'B');
  assert.equal(grade(99, null), 'B');
  assert.equal(grade(100, 0), 'A');
  assert.equal(grade(100, null), 'A');
});
