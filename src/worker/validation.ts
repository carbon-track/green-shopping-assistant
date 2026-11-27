import { normalizeAsin, parseAmazonProductUrl } from '../shared/amazon';
import {
  AMAZON_US, COPY_PAPER, type AnalysisRequest, type EvidenceSource, type ExampleProduct,
  type PaperSpecs, type ProductCategory, type ProductHints, type Surface,
} from '../shared/contracts';
import { isScoringProfile, type EvidenceRecord, type OfferRecord, type ProductIdentity, type ProductLinkRecord, type ScoringProfile } from './domain';
import type { CatalogImport, CatalogSource, ImportListing } from './repository';

const SURFACES = ['web', 'extension'] as const;
const CATEGORIES = [COPY_PAPER, 'other', 'unknown'] as const;
const TELEMETRY_EVENTS = ['pilot-session', 'rated-pilot-session', 'recommendations-shown', 'recommendation-click'] as const;
export type TelemetryEvent = typeof TELEMETRY_EVENTS[number];

export class InvalidInput extends Error {}

function reject(field: string): never {
  throw new InvalidInput(`Invalid ${field}.`);
}

function object(input: unknown, field: string, keys: readonly string[]): Record<string, unknown> {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) return reject(field);
  const value = input as Record<string, unknown>;
  if (Object.keys(value).some((key) => !keys.includes(key))) return reject(field);
  return value;
}

function text(input: unknown, field: string, limit: number): string {
  if (typeof input !== 'string' || input.length > limit || !input.trim()) return reject(field);
  return input.trim();
}

function number(input: unknown, field: string, min: number, max: number, integer = false): number {
  if (typeof input !== 'number' || !Number.isFinite(input) || input < min || input > max
      || (integer && !Number.isSafeInteger(input))) return reject(field);
  return input;
}

function boolean(input: unknown, field: string): boolean {
  if (typeof input !== 'boolean') return reject(field);
  return input;
}

function oneOf<const T extends string>(input: unknown, field: string, choices: readonly T[]): T {
  if (typeof input !== 'string' || !choices.includes(input as T)) return reject(field);
  return input as T;
}

function list(input: unknown, field: string, max: number): unknown[] {
  if (!Array.isArray(input) || input.length > max) return reject(field);
  return input;
}

function asin(input: unknown): string {
  const raw = text(input, 'ASIN', 16);
  const value = /^[a-z0-9]{10}$/i.test(raw) ? normalizeAsin(raw) : null;
  return value ?? reject('ASIN');
}

function stableId(input: unknown, field: string): string {
  const value = text(input, field, 100);
  return /^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/.test(value) ? value : reject(field);
}

function normalizedIdentifier(value: string): string {
  if (/\p{Cs}/u.test(value)) return reject('product identifier');
  return value.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
}

function secureUrl(input: unknown, field: string): string {
  try {
    const url = new URL(text(input, field, 2048));
    if (url.protocol === 'https:' && !url.port && !url.username && !url.password) return url.href;
  } catch {
    return reject(field);
  }
  return reject(field);
}

function timestamp(input: unknown, field: string): string {
  const raw = text(input, field, 24);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(raw)) return reject(field);
  const parsed = Date.parse(raw);
  const standardized = raw.length === 20 ? raw.replace('Z', '.000Z') : raw;
  if (!Number.isFinite(parsed) || new Date(parsed).toISOString() !== standardized) return reject(field);
  return standardized;
}

function surfaces(input: unknown): Surface[] {
  const values = list(input, 'surfaces', SURFACES.length).map((surface) => oneOf(surface, 'surface', SURFACES));
  if (new Set(values).size !== values.length) return reject('surfaces');
  return values.sort();
}

function paperSpecs(input: unknown): PaperSpecs {
  const value = object(input, 'paper specifications', ['size', 'weightLb', 'brightness', 'sheetCount']);
  return {
    size: text(value.size, 'paper size', 40).toLowerCase(),
    weightLb: number(value.weightLb, 'paper weight', 0.1, 1000),
    brightness: number(value.brightness, 'brightness', 0, 120),
    sheetCount: number(value.sheetCount, 'sheet count', 1, 1_000_000, true),
  };
}

function category(input: unknown): ProductCategory {
  return oneOf(input, 'category', CATEGORIES);
}

export function parseAnalysisRequest(input: unknown): AnalysisRequest {
  const value = object(input, 'analysis request', ['marketplace', 'asin', 'surface', 'hints']);
  const surface = oneOf(value.surface, 'surface', SURFACES);
  const request: AnalysisRequest = {
    marketplace: oneOf(value.marketplace, 'marketplace', [AMAZON_US]), asin: asin(value.asin), surface,
  };
  if (value.hints !== undefined) {
    if (surface !== 'extension') return reject('web product hints');
    const hints = object(value.hints, 'product hints', ['category', 'specs']);
    const productHints: ProductHints = { category: category(hints.category) };
    if (hints.specs !== undefined) {
      if (productHints.category !== COPY_PAPER) return reject('paper specifications');
      productHints.specs = paperSpecs(hints.specs);
    }
    request.hints = productHints;
  }
  return request;
}

export function parseTelemetry(input: unknown): { surface: Surface; event: TelemetryEvent } {
  const value = object(input, 'telemetry request', ['surface', 'event']);
  return {
    surface: oneOf(value.surface, 'surface', SURFACES),
    event: oneOf(value.event, 'event', TELEMETRY_EVENTS),
  };
}

function scoringProfile(input: unknown): ScoringProfile {
  const value = object(input, 'scoring profile', ['id', 'name', 'version', 'provisional', 'fiberWeight', 'packagingWeight', 'thresholds']);
  const thresholds = object(value.thresholds, 'thresholds', ['A', 'B', 'C', 'D']);
  const result: ScoringProfile = {
    id: stableId(value.id, 'profile ID'),
    name: text(value.name, 'profile name', 125),
    version: stableId(value.version, 'profile version'),
    provisional: boolean(value.provisional, 'provisional status'),
    fiberWeight: number(value.fiberWeight, 'fiber weight', 0, 1),
    packagingWeight: number(value.packagingWeight, 'packaging weight', 0, 1),
    thresholds: {
      A: number(thresholds.A, 'grade A threshold', 0, 100),
      B: number(thresholds.B, 'grade B threshold', 0, 100),
      C: number(thresholds.C, 'grade C threshold', 0, 100),
      D: number(thresholds.D, 'grade D threshold', 0, 100),
    },
  };
  if (!isScoringProfile(result)) return reject('scoring profile');
  return result;
}

function evidenceSource(input: unknown): EvidenceSource {
  const source = object(input, 'evidence source', ['title', 'url', 'tier', 'excerpt']);
  const result: EvidenceSource = {
    title: text(source.title, 'source title', 200), url: secureUrl(source.url, 'evidence URL'),
    tier: oneOf(source.tier, 'source tier', ['certification', 'manufacturer', 'listing']),
  };
  if (source.excerpt !== undefined) result.excerpt = text(source.excerpt, 'source excerpt', 600);
  return result;
}

function evidence(
  input: unknown, packaging: boolean, now: number, catalogSource: CatalogSource,
  listingAsin: string, identity: ProductIdentity | undefined,
): EvidenceRecord | null {
  if (input === null) return null;
  const value = object(input, 'evidence', ['status', 'value', 'checkedAt', 'expiresAt', 'sources', 'review']);
  const status = oneOf(value.status, 'evidence status', ['verified', 'pending', 'conflicted', 'withdrawn']);
  let bounds: EvidenceRecord['value'] = null;
  if (value.value !== null) {
    const interval = object(value.value, 'evidence interval', ['min', 'max']);
    const min = number(interval.min, 'evidence lower bound', 0, 100);
    const max = number(interval.max, 'evidence upper bound', min, 100);
    if (packaging && (min !== max || (min !== 0 && min !== 100))) return reject('packaging evidence');
    bounds = { min, max };
  }
  const checkedAt = value.checkedAt === null ? null : timestamp(value.checkedAt, 'evidence checked time');
  const sources = list(value.sources, 'evidence sources', 8).map(evidenceSource);
  if ((checkedAt && Date.parse(checkedAt) > now) ||
      (status === 'verified' && (!bounds || !checkedAt || !sources.some((source) => source.tier !== 'listing')))) {
    return reject('verified evidence');
  }
  const result: EvidenceRecord = { status, value: bounds, checkedAt, sources };
  if (value.expiresAt !== undefined) result.expiresAt = timestamp(value.expiresAt, 'evidence expiration');
  if (value.review !== undefined || catalogSource === 'approved') {
    const review = object(value.review, 'evidence review', ['reviewer', 'scope', 'scopeId']);
    const scope = oneOf(review.scope, 'claim scope', ['mpn', 'upc', 'asin']);
    const scopeId = text(review.scopeId, 'claim scope ID', 80);
    const matchesScope = packaging
      ? scope === 'asin' && asin(scopeId) === listingAsin
      : scope !== 'asin' && identity?.[scope] !== undefined && normalizedIdentifier(scopeId) === identity[scope];
    if (!matchesScope) return reject('claim scope');
    result.review = { reviewer: text(review.reviewer, 'evidence reviewer', 100), scope, scopeId: packaging ? listingAsin : normalizedIdentifier(scopeId) };
  }
  return result;
}

function offer(input: unknown, now: number, catalogSource: CatalogSource): OfferRecord | null {
  if (input === null) return null;
  const value = object(input, 'offer', ['currency', 'totalCents', 'checkedAt', 'available', 'eligible', 'surfaces', 'review']);
  const checkedAt = timestamp(value.checkedAt, 'offer checked time');
  if (Date.parse(checkedAt) > now) return reject('offer checked time');
  const result: OfferRecord = {
    currency: oneOf(value.currency, 'offer currency', ['USD']),
    totalCents: number(value.totalCents, 'offer price', 1, 100_000_000, true),
    checkedAt,
    available: boolean(value.available, 'offer availability'),
    eligible: boolean(value.eligible, 'offer eligibility'),
    surfaces: surfaces(value.surfaces),
  };
  if (value.review !== undefined || catalogSource === 'approved') {
    const review = object(value.review, 'offer review', ['source', 'sourceUrl', 'buyBox', 'oneTime', 'fulfillment']);
    result.review = {
      source: text(review.source, 'offer source', 200),
      sourceUrl: secureUrl(review.sourceUrl, 'offer source URL'),
      buyBox: boolean(review.buyBox, 'Buy Box status'),
      oneTime: boolean(review.oneTime, 'one-time offer status'),
      fulfillment: oneOf(review.fulfillment, 'offer fulfillment', ['prime-free-shipping', 'fulfilled-by-amazon', 'other']),
    };
    const qualifies = result.review.buyBox && result.review.oneTime && result.review.fulfillment !== 'other';
    if (result.eligible !== qualifies) return reject('offer qualification');
  }
  return result;
}

function link(input: unknown, listingAsin: string): ProductLinkRecord | null {
  if (input === null) return null;
  const value = object(input, 'product link', ['url', 'surfaces']);
  const parsed = parseAmazonProductUrl(text(value.url, 'product link', 2048));
  if (!parsed.ok || parsed.asin !== listingAsin) return reject('product link');
  return { url: parsed.canonicalUrl, surfaces: surfaces(value.surfaces) };
}

function productIdentity(input: unknown): ProductIdentity {
  const value = object(input, 'product identity', ['brand', 'mpn', 'upc']);
  const brand = normalizedIdentifier(text(value.brand, 'product brand', 80));
  const mpn = value.mpn === undefined ? undefined : normalizedIdentifier(text(value.mpn, 'manufacturer part number', 80));
  const upc = value.upc === undefined ? undefined : text(value.upc, 'UPC', 12);
  if (!brand || (!mpn && !upc) || (upc && !/^\d{12}$/.test(upc))) return reject('product identity');
  return { brand, ...(mpn ? { mpn } : {}), ...(upc ? { upc } : {}) };
}

function importListing(input: unknown, now: number, catalogSource: CatalogSource): ImportListing {
  const item = object(input, 'listing', ['id', 'asin', 'title', 'standardProductId', 'productIdentity', 'category', 'specs', 'surfaces', 'fiber', 'packaging', 'offer', 'link']);
  const listingAsin = asin(item.asin);
  const visibility = surfaces(item.surfaces);
  const identity = item.productIdentity !== undefined || catalogSource === 'approved' ? productIdentity(item.productIdentity) : undefined;
  const commercialOffer = offer(item.offer, now, catalogSource);
  const productLink = link(item.link, listingAsin);
  if (commercialOffer?.surfaces.some((surface) => !visibility.includes(surface)) ||
      productLink?.surfaces.some((surface) => !visibility.includes(surface))) return reject('listing surface permissions');
  const standardProductId = identity
    ? `ecopick:product:${encodeURIComponent(identity.brand)}:${identity.mpn ? `mpn:${encodeURIComponent(identity.mpn)}` : `upc:${identity.upc}`}`
    : stableId(item.standardProductId, 'standard product ID');
  return {
    id: stableId(item.id, 'listing ID'),
    asin: listingAsin,
    title: text(item.title, 'listing title', 200),
    standardProductId,
    ...(identity ? { productIdentity: identity } : {}),
    category: category(item.category),
    specs: item.specs === null ? null : paperSpecs(item.specs),
    surfaces: visibility,
    fiber: evidence(item.fiber, false, now, catalogSource, listingAsin, identity),
    packaging: evidence(item.packaging, true, now, catalogSource, listingAsin, identity),
    offer: commercialOffer,
    link: productLink,
  };
}

export function parseCatalogImport(input: unknown, now: number): CatalogImport {
  const payload = object(input, 'catalog import', ['source', 'expectedGeneration', 'profile', 'listings', 'examples']);
  const source = oneOf(payload.source, 'catalog source', ['approved', 'synthetic']);
  const expectedGeneration = payload.expectedGeneration === null ? null : text(payload.expectedGeneration, 'catalog generation', 64);
  if (expectedGeneration !== null && !/^[0-9a-f]{64}$/.test(expectedGeneration)) return reject('catalog generation');
  const profile = scoringProfile(payload.profile);
  const listings = list(payload.listings, 'listings', 100).map((item) => importListing(item, now, source));
  const byAsin = new Map(listings.map((item) => [item.asin, item]));
  if (listings.length !== byAsin.size || listings.length !== new Set(listings.map((item) => item.id)).size) {
    return reject('duplicate listings');
  }
  const productFibers = new Map<string, string>();
  const productAliases = new Map<string, string>();
  const productIdentities = new Map<string, NonNullable<ImportListing['productIdentity']>>();
  for (const item of listings) {
    const fiber = JSON.stringify(item.fiber);
    const previousFiber = productFibers.get(item.standardProductId);
    if (previousFiber !== undefined && previousFiber !== fiber) return reject('inconsistent standard-product fiber evidence');
    productFibers.set(item.standardProductId, fiber);
    if (item.productIdentity) {
      const { brand, mpn, upc } = item.productIdentity;
      const previousIdentity = productIdentities.get(item.standardProductId);
      if (previousIdentity?.upc && upc && previousIdentity.upc !== upc) return reject('inconsistent product identifiers');
      productIdentities.set(item.standardProductId, { brand, mpn, upc: upc ?? previousIdentity?.upc });
      for (const alias of [mpn && JSON.stringify([brand, 'mpn', mpn]), upc && JSON.stringify([brand, 'upc', upc])]) {
        if (!alias) continue;
        const owner = productAliases.get(alias);
        if (owner && owner !== item.standardProductId) return reject('inconsistent product identifiers');
        productAliases.set(alias, item.standardProductId);
      }
    }
  }
  const examples: ExampleProduct[] = list(payload.examples ?? [], 'examples', 8).map((input) => {
    const item = object(input, 'example', ['asin', 'title']);
    const exampleAsin = asin(item.asin);
    if (!byAsin.get(exampleAsin)?.surfaces.includes('web')) return reject('example listing');
    return { asin: exampleAsin, title: text(item.title, 'example title', 200) };
  });
  if (examples.length !== new Set(examples.map((item) => item.asin)).size) return reject('duplicate examples');
  return { source, expectedGeneration, profile, listings, examples };
}
