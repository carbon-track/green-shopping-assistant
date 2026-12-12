import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeAsin, parseAmazonLookup, parseAmazonProductUrl } from '../src/shared/amazon';
import { compareFiber } from '../src/shared/comparison';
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

test('website accepts pasted product links, display URLs and ASINs without relaxing outbound link validation', () => {
  const expected = parseAmazonProductUrl('https://www.amazon.com/dp/B00154Z0L4');
  for (const input of [' b00154z0l4 ', 'amazon.com/dp/B00154Z0L4', 'www.amazon.com/gp/product/B00154Z0L4?tag=abc']) {
    assert.deepEqual(parseAmazonLookup(input), expected);
    assert.equal(parseAmazonProductUrl(input).ok, false);
  }
  assert.deepEqual(parseAmazonLookup(' https://www.amazon.com/paper/dp/B00154Z0L4/ref=x?tag=abc '), expected);
  for (const invalid of ['amazon.com.example.org/dp/B00154Z0L4', 'amazon.com/s?k=paper', 'a.co/d/test', 'B0123']) {
    assert.equal(parseAmazonLookup(invalid).ok, false);
  }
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
    ['B000000004', 'higher'], ['B000000002', 'overlap'], ['B000000003', 'overlap'],
  ]);
});

test('prefers higher scores and then coverage and stable IDs, independent of price, with one listing per model', () => {
  const current = listing(PRODUCT_ASIN, { fiber: verified(30) });
  const partial = listing('B000000002', { packaging: null });
  const full = listing('B000000003', { offer: null });
  const best = listing('B000000004', { packaging: verified(100), offer: { ...current.offer!, totalCents: 3000 } });
  const alias = listing('B000000005', { standardProductId: full.standardProductId });
  const wrongWeight = listing('B000000006', { specs: { ...PAPER, weightLb: 24 } });
  const lowLight = listing('B000000007', { specs: { ...PAPER, brightness: 91 } });
  const records = [current, alias, wrongWeight, lowLight, partial, full, best];
  const expected = [best.asin, full.asin, partial.asin];
  assert.deepEqual(result(records).recommendations.map(r => r.product.asin), expected);
  assert.deepEqual(result(records.reverse().map(item => ({ ...item, offer: null }))).recommendations.map(r => r.product.asin), expected);
  const fourth = listing('B000000008', { fiber: verified(60) });
  assert.deepEqual(result([...records, fourth]).recommendations.map(r => r.product.asin), expected);
});

test('computes exact unit premiums before rounding, only with two valid offers', () => {
  const offer = { ...listing(PRODUCT_ASIN).offer!, totalCents: 400 };
  const current = listing(PRODUCT_ASIN, { fiber: verified(30), offer });
  const candidate = listing('B000000002', { specs: { ...PAPER, sheetCount: 1500 } });
  for (const [totalCents, premium, high] of [[1800, 200, false], [1801, 200, true], [1000, -67, false], [1200, 0, false]] as const) {
    const [item] = result([current, { ...candidate, offer: { ...offer, totalCents } }]).recommendations;
    assert.equal(item.premiumPer500Cents, premium);
    assert.equal(item.highPremium, high);
  }
  for (const [left, right] of [[null, offer], [offer, null], [null, null]] as const) {
    const analysis = result([{ ...current, offer: left }, { ...candidate, offer: right }]);
    const [item] = analysis.recommendations;
    assert.equal(analysis.product?.price?.totalCents ?? null, left?.totalCents ?? null);
    assert.equal(item.product.price?.totalCents ?? null, right?.totalCents ?? null);
    assert.equal(item.premiumPer500Cents, null);
    assert.equal(item.highPremium, false);
  }
});

test('keeps comparisons when offers expire or commercial permissions differ by surface', () => {
  const selected = listing(PRODUCT_ASIN, { fiber: verified(30) });
  const webOnly = listing('B000000002', { offer: { ...selected.offer!, surfaces: ['web'] } });
  const stale = listing('B000000003', { offer: { ...selected.offer!, checkedAt: '2026-11-25T12:00:00.000Z' } });
  const both = listing('B000000004', { specs: { ...PAPER, brightness: 92, sheetCount: 1_000 } });
  const web = result([selected, webOnly, stale, both]);
  const extension = result([selected, webOnly, stale, both], { surface: 'extension' });
  for (const response of [web, extension]) {
    assert.deepEqual(response.recommendations.map(r => r.product.asin), [webOnly.asin, stale.asin, both.asin]);
    assert.equal(response.recommendations[1].product.price, null);
    assert.equal(response.recommendations[1].premiumPer500Cents, null);
    assert.equal(response.recommendations[2].premiumPer500Cents, -400);
  }
  assert.equal(web.recommendations[0].product.productUrl, webOnly.link?.url);
  assert.equal(web.recommendations[0].premiumPer500Cents, 0);
  assert.equal(extension.recommendations[0].product.price, null);
  assert.equal(extension.recommendations[0].product.productUrl, null);
  assert.equal(extension.product?.productUrl, null);
});

test('shows percentage point differences only for two exact fiber values', () => {
  const evidence = (min: number, max = min) => result([listing(PRODUCT_ASIN, { fiber: verified(min, max) })]).evidence!;
  assert.match(compareFiber(evidence(30), evidence(100))!, /70 percentage points more.*100% vs. 30%/);
  assert.doesNotMatch(compareFiber(evidence(30, 50), evidence(100))!, /percentage points/);
  assert.equal(compareFiber(evidence(30), evidence(30)), null);
  assert.equal(compareFiber(null, evidence(100)), '100% post-consumer recycled fiber');
});

test('distinguishes unidentified URLs, unsupported categories, and same-spec references for unindexed items', () => {
  const options = { hints: { category: COPY_PAPER, specs: PAPER } } as const;
  const fallback = listing('B000000002', { offer: null });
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
