import {
  AMAZON_US,
  COPY_PAPER,
  type AnalysisRequest,
  type AnalysisResponse,
  type EvidenceSource,
  type EvidenceSummary,
  type Grade,
  type Interval,
  type MetricResult,
  type PaperSpecs,
  type Price,
  type ProductCategory,
  type ProductSummary,
  type Rating,
  type Recommendation,
  type Surface,
} from '../shared/contracts';
import { parseAmazonProductUrl } from '../shared/amazon';
import type { Product } from '../shared/products';

export interface ScoringProfile {
  id: string;
  name: string;
  version: string;
  provisional: boolean;
  fiberWeight: number;
  packagingWeight: number;
  thresholds: Record<Exclude<Grade, 'E'>, number>;
}

export interface EvidenceRecord {
  status: 'verified' | 'pending' | 'conflicted' | 'withdrawn';
  value: Interval | null;
  checkedAt: string | null;
  expiresAt?: string;
  sources: readonly EvidenceSource[];
  review?: { reviewer: string; scope: 'mpn' | 'upc' | 'asin'; scopeId: string };
}

export interface OfferRecord {
  currency: 'USD';
  totalCents: number;
  checkedAt: string;
  available: boolean;
  eligible: boolean;
  surfaces: readonly Surface[];
  review?: {
    source: string;
    sourceUrl: string;
    buyBox: boolean;
    oneTime: boolean;
    fulfillment: 'prime-free-shipping' | 'fulfilled-by-amazon' | 'other';
  };
}

export interface ProductLinkRecord {
  url: string;
  surfaces: readonly Surface[];
}

export interface ProductIdentity {
  brand: string;
  mpn?: string;
  upc?: string;
}

export interface ListingRecord {
  id: string;
  asin: string;
  title: string;
  standardProductId: string;
  productIdentity?: ProductIdentity;
  revisionId: string;
  category: ProductCategory;
  specs: PaperSpecs | null;
  surfaces: readonly Surface[];
  fiber: EvidenceRecord | null;
  packaging: EvidenceRecord | null;
  offer: OfferRecord | null;
  link: ProductLinkRecord | null;
}

export interface DomainInput {
  request: AnalysisRequest;
  now: number;
  profile: ScoringProfile;
  records: readonly ListingRecord[];
}

export const PROVISIONAL_PAPER_PROFILE: ScoringProfile = {
  id: 'copy-paper-materials-packaging',
  name: 'Copy paper materials and packaging rating',
  version: '0.1.0',
  provisional: true,
  fiberWeight: 0.8,
  packagingWeight: 0.2,
  thresholds: { A: 80, B: 60, C: 40, D: 20 },
};

/** Formal rule. Rationale, sources and worked examples: algorithm_log.md. */
export const PAPER_PROFILE_V1: ScoringProfile = {
  id: 'copy-paper-materials-packaging',
  name: 'Copy Paper Materials & Packaging Rating',
  version: '1.0.0',
  provisional: false,
  fiberWeight: 0.9,
  packagingWeight: 0.1,
  thresholds: { A: 90, B: 45, C: 27, D: 11 },
};

// A model-specific manufacturer reference never sets a grade or verifies a listing.
export const MANUFACTURER_REPORTS_V1 = {
  version:'1.0.0',
  airpods:{model:'MFHP4LL/A',recycled:40,carbon:13,date:'Sep 2025',
    url:'https://www.apple.com/environment/pdf/products/airpods/Apple_AirPods_Pro_3_PER_Sept2025.pdf'},
} as const;

// Private EPA candidate matching is independent of public verification and scoring.
export const CANDIDATES_V1 = { version:'1.0.0', maxAgeDays:30 } as const;

// Reviewed manufacturer references are informational only. They never enter a score.
export const REPORT_REFERENCES_V1 = {version:'1.0.0',indexMaxAgeDays:30,refreshDays:7} as const;

// Private discovery candidates only. Published reports still require explicit review.
export const REPORT_DISCOVERY_V1 = {version:'1.0.0',candidateDays:30,missDays:30,failureDays:7} as const;

// Shopper-facing references are informational only, separate from reviewed claims.
export const SHOPPING_REFERENCES_V1 = { version:'1.0.0', indexVersion:CANDIDATES_V1.version } as const;

// Claim verification has its own version. It cannot modify a score or a grade.
export const CLAIM_REVIEW_V1 = { version:'1.0.0', maxAgeDays:90, maxSources:5 } as const;

export function currentClaimReview(checkedAt: string, now: number) {
  return withinAge(checkedAt,now,CLAIM_REVIEW_V1.maxAgeDays * DAY_MS);
}

// These are independent single-indicator scores, never inputs to a catalog Rating.
// Versions, rationale and examples are kept in algorithm_log.md.
export const ELECTRONICS_V1 = {
  version:'1.0.0',
  checked:'2026-12-25',
  cycleReference:1000,
  standbyReference:0.5,
  idleReference:0.1,
  access:{independent:100, user:75, technician:50, sealed:10},
  sources:{
    access:'https://eur-lex.europa.eu/eli/reg/2023/1542/oj/eng',
    cycles:'https://eur-lex.europa.eu/eli/reg/2023/1670/oj/eng',
    display:'https://eur-lex.europa.eu/eli/reg/2019/2021/oj/eng',
    standby:'https://eur-lex.europa.eu/eli/reg/2023/826/oj/eng',
    idle:'https://eur-lex.europa.eu/eli/reg/2019/1782/oj/eng',
  },
} as const;

export type ElectronicInput =
  | {kind:'access';value:keyof typeof ELECTRONICS_V1.access}
  | {kind:'cycles'|'standby'|'idle';value:number};

// Use only one named dimension at a time. Never infer a result from missing fields.
export function electronicIndicator(input:ElectronicInput) {
  const rule = ELECTRONICS_V1;
  if (input.kind === 'access') {
    if (!Object.hasOwn(rule.access,input.value)) return null;
    return indicator(rule.access[input.value]);
  }
  const n = input.value;
  if (!Number.isFinite(n) || n < 0) return null;
  if (input.kind === 'cycles') {
    if (!Number.isInteger(n) || n < 1 || n > 20000) return null;
    return indicator(100 * n / rule.cycleReference);
  }
  if (input.kind !== 'idle' && input.kind !== 'standby') return null;
  if (n > (input.kind === 'idle' ? 10 : 100)) return null;
  const reference = input.kind === 'idle' ? rule.idleReference : rule.standbyReference;
  return indicator(100 * reference / (reference + n));
}

// Local estimates only. Evidence weights describe the factors with usable data,
// not the likelihood that a listing is genuine. See algorithm_log.md.
export const DEVICE_PROFILE_V1 = {
  version:'1.0.0',
  checked:'2026-12-28',
  weights:{carbon:25,repair:25,life:20,materials:15,energy:15},
  // Fixed launch configurations, including packaging and in-box accessories.
  referenceKg:{smartphone:56,headphones:13},
  updateYears:7,
} as const;
export type DeviceFactor = keyof typeof DEVICE_PROFILE_V1.weights;
export type FactorRange = {min:number;max:number};

export function deviceEstimate(values:Partial<Record<DeviceFactor,FactorRange>>) {
  let coverage = 0, count = 0, low = 0, high = 0;
  for (const [key,weight] of Object.entries(DEVICE_PROFILE_V1.weights)) {
    const range = values[key as DeviceFactor];
    if (!range || !Number.isFinite(range.min) || !Number.isFinite(range.max)
      || range.min<0 || range.max>100 || range.min>range.max) continue;
    coverage += weight;
    count++;
    low += weight * range.min;
    high += weight * range.max;
  }
  // Never spread the weight of a missing factor across the other factors.
  const overall = coverage===100
    ? {min:Math.floor(low/100),max:Math.ceil(high/100),
        grade:indicator(low/100).grade,upperGrade:indicator(high/100).grade}
    : undefined;
  return {coverage,count,overall};
}

export const INDICATORS_V1 = {
  version: '1.0.0',
  bands: { A:80, B:60, C:40, D:20 },
  pcr: {
    name:'Post-consumer share estimate',
    source:'https://www.ftc.gov/business-guidance/resources/environmental-claims-summary-green-guides',
  },
  showerhead: { baseline:2.5, source:'https://www.epa.gov/watersense/showerheads' },
  'bath-faucet': { baseline:2.2, source:'https://www.epa.gov/system/files/documents/2023-08/ws-homes-TRM-3-BathroomSinkFaucetsTechSheet.pdf' },
  air: { source:'https://www.energystar.gov/products/air_purifiers_cleaners/key_product_criteria' },
} as const;

function indicator(points: number) {
  // Stabilize exact decimal boundaries such as 2.0 / 2.5 before assigning a band.
  const raw = Number(Math.min(100, Math.max(0, points)).toFixed(10));
  const grade: Grade = (['A','B','C','D'] as const).find(g => raw >= INDICATORS_V1.bands[g]) ?? 'E';
  return { score: Math.round(raw), grade };
}

export function listingIndicator({category, specs}: Product) {
  const {pcr, flow} = specs;
  if (['toilet-paper','facial-tissue','paper-towel','paper-napkin','trash-bag'].includes(category)) {
    if (!Number.isFinite(pcr) || pcr < 0 || pcr > 100) return {missing:'Need the product’s post-consumer percentage.'};
    return { ...indicator(pcr), ...INDICATORS_V1.pcr, metric:'pcr', value:pcr + '% post-consumer',
      basis:'The score equals the listed post-consumer percentage of the product. Packaging and unspecified recycled material are excluded.' };
  }
  if (category === 'showerhead' || category === 'bath-faucet') {
    const {baseline,source} = INDICATORS_V1[category];
    if (!Number.isFinite(flow) || flow < 0.5 || flow > 5) return {missing:'Need a single comparable flow rate in gpm.'};
    return { ...indicator(200 * (1 - flow / baseline)), name:'Flow reduction estimate', source,
      metric:'flow', value:flow + ' gpm vs ' + baseline + ' gpm',
      basis:'US reference flow: ' + baseline + ' gpm. Each percentage point below it earns 2 points, capped at 100. At or above it earns 0. Assumes comparable pressure. Actual use and spray performance can vary.' };
  }
  return null;
}

// Only for a reviewed identity matched against the current US v3.0 source.
export function airEfficiency(pm25: number, ief: number) {
  if (!Number.isFinite(pm25) || pm25 < 30 || pm25 > 600 || !Number.isFinite(ief)) return null;
  const minimum = pm25 < 100 ? 4.4 : pm25 < 150 ? 5.4 : 5.6;
  if (ief < minimum) return null;
  return { ...indicator(50 * ief / minimum), minimum };
}

// Local listing estimate only. Never issue a catalog Rating from unverified specs.
export const LED_EFFICACY_PREVIEW = {
  id: 'led-efficacy', version: '0.1.0', name: 'LED efficacy estimate',
  reference: 210, thresholds: { A: 160, B: 135, C: 110, D: 85 },
  source: 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02019R2015-20230930',
} as const;

export function estimateLedEfficacy(lumens: number, watts: number) {
  if (!Number.isFinite(lumens) || !Number.isFinite(watts) || lumens <= 0 || watts <= 0) return null;
  const efficacy = lumens / watts;
  if (!Number.isFinite(efficacy)) return null;
  const { reference, thresholds } = LED_EFFICACY_PREVIEW;
  const grade: Grade = (['A','B','C','D'] as const).find(g => efficacy >= thresholds[g]) ?? 'E';
  return { grade, score: Math.round(Math.min(1, efficacy / reference) * 100), efficacy };
}

const DAY_MS = 24 * 60 * 60 * 1_000;
const GRADES = ['A', 'B', 'C', 'D', 'E'] as const;
const UNKNOWN_RANGE: Interval = { min: 0, max: 100 };

type Fraction = { numerator: bigint; denominator: bigint };

interface Candidate {
  standardProductId: string;
  recommendation: Recommendation;
}

export function isComparablePaperSpecs(specs: PaperSpecs | null | undefined): specs is PaperSpecs {
  return !!specs
    && specs.size === 'letter'
    && Number.isFinite(specs.weightLb)
    && specs.weightLb > 0
    && Number.isFinite(specs.brightness)
    && specs.brightness >= 92
    && Number.isSafeInteger(specs.sheetCount)
    && specs.sheetCount >= 500
    && specs.sheetCount % 500 === 0;
}

export function isScoringProfile(profile: ScoringProfile): boolean {
  const { fiberWeight, packagingWeight, thresholds } = profile;
  return profile.id.length > 0
    && profile.name.length > 0
    && profile.version.length > 0
    && typeof profile.provisional === 'boolean'
    && fiberWeight > 0
    && packagingWeight >= 0
    && Math.abs(fiberWeight + packagingWeight - 1) < Number.EPSILON
    && thresholds.A <= 100
    && thresholds.A > thresholds.B
    && thresholds.B > thresholds.C
    && thresholds.C > thresholds.D
    && thresholds.D > 0;
}

function withinAge(checkedAt: string, now: number, maxAge: number): boolean {
  const age = now - Date.parse(checkedAt);
  return age >= 0 && age < maxAge;
}

function rangeIsValid(value: Interval | null, metric: MetricResult['metric']): value is Interval {
  if (!value || !Number.isFinite(value.min) || !Number.isFinite(value.max)) return false;
  if (metric === 'plastic-free-packaging') {
    return value.min === value.max && (value.min === 0 || value.min === 100);
  }
  return value.min >= 0 && value.max <= 100 && value.min <= value.max;
}

function isWebSource(source: EvidenceSource): boolean {
  if (source.tier === 'listing') return false;
  try {
    const url = new URL(source.url);
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password;
  } catch {
    return false;
  }
}

function getMetric(
  metric: MetricResult['metric'],
  weight: number,
  record: EvidenceRecord | null,
  now: number,
): MetricResult {
  const result: MetricResult = {
    metric,
    weight,
    status: 'missing',
    value: null,
    checkedAt: record?.checkedAt ?? null,
    sources: record?.sources.filter(isWebSource) ?? [],
  };
  if (!record || record.status === 'pending') return result;
  if (record.status === 'withdrawn' || record.status === 'conflicted') {
    return { ...result, status: record.status };
  }
  if (!record.checkedAt || !withinAge(record.checkedAt, now, 90 * DAY_MS)
    || (record.expiresAt && !(Date.parse(record.expiresAt) > now))) {
    return { ...result, status: 'expired' };
  }
  if (!rangeIsValid(record.value, metric)
    || result.sources.length === 0) return result;
  return { ...result, status: 'verified', value: record.value };
}

function normalizePrecision(value: number): number {
  return Number(value.toFixed(10));
}

function gradeFor(score: number, profile: ScoringProfile): Grade {
  for (const grade of GRADES) {
    if (grade === 'E' || score >= profile.thresholds[grade]) return grade;
  }
  return 'E';
}

function evaluateEvidence(
  record: ListingRecord,
  profile: ScoringProfile,
  now: number,
): { rating: Rating | null; evidence: EvidenceSummary } {
  const fiber = getMetric('post-consumer-fiber', profile.fiberWeight, record.fiber, now);
  const packaging = getMetric('plastic-free-packaging', profile.packagingWeight, record.packaging, now);
  const metrics = [fiber, packaging];
  const coverage = normalizePrecision(metrics.reduce((total, metric) => (
    total + (metric.status === 'verified' ? metric.weight : 0)
  ), 0));
  const conflict = metrics.some((metric) => metric.status === 'conflicted');
  const evidence: EvidenceSummary = { status: 'verified', coverage, metrics };
  if (conflict) return { rating: null, evidence: { ...evidence, status: 'under-review' } };
  if (!fiber.value) return { rating: null, evidence: { ...evidence, status: 'insufficient' } };

  const packagingRange = packaging.value ?? UNKNOWN_RANGE;
  const score = {
    min: normalizePrecision(fiber.value.min * fiber.weight + packagingRange.min * packaging.weight),
    max: normalizePrecision(fiber.value.max * fiber.weight + packagingRange.max * packaging.weight),
  };
  const rating: Rating = {
    profileId: profile.id,
    profileName: profile.name,
    profileVersion: profile.version,
    revisionId: record.revisionId,
    provisional: profile.provisional,
    score,
    grade: gradeFor(score.min, profile),
    upperGrade: gradeFor(score.max, profile),
  };
  if (packaging.status !== 'verified') evidence.status = 'partial';
  return { rating, evidence };
}

function normalizedPrice(cents: number, specs: PaperSpecs): Fraction {
  return { numerator: BigInt(cents), denominator: BigInt(specs.sheetCount / 500) };
}

function difference(left: Fraction, right: Fraction): Fraction {
  return {
    numerator: left.numerator * right.denominator - right.numerator * left.denominator,
    denominator: left.denominator * right.denominator,
  };
}

function compareFractions(left: Fraction, right: Fraction): number {
  const delta = left.numerator * right.denominator - right.numerator * left.denominator;
  return delta === 0n ? 0 : delta < 0n ? -1 : 1;
}

function roundFraction(fraction: Fraction): number {
  const { numerator, denominator } = fraction;
  const magnitude = numerator < 0n ? -numerator : numerator;
  const rounded = Number((2n * magnitude + denominator) / (2n * denominator));
  return numerator < 0n && rounded > 0 ? -rounded : rounded;
}

function getPrice(record: ListingRecord, input: DomainInput): Price | null {
  const { offer, specs } = record;
  if (!offer || !isComparablePaperSpecs(specs) || !offer.surfaces.includes(input.request.surface)
    || !offer.available || !offer.eligible || offer.currency !== 'USD'
    || !Number.isSafeInteger(offer.totalCents) || offer.totalCents < 0
    || !withinAge(offer.checkedAt, input.now, DAY_MS)) return null;

  return {
    currency: 'USD',
    totalCents: offer.totalCents,
    per500Cents: roundFraction(normalizedPrice(offer.totalCents, specs)),
    checkedAt: offer.checkedAt,
  };
}

function getProduct(record: ListingRecord, input: DomainInput): ProductSummary {
  const { link } = record;
  let productUrl: string | null = null;
  if (link?.surfaces.includes(input.request.surface)) {
    const parsed = parseAmazonProductUrl(link.url);
    if (parsed.ok && parsed.asin === record.asin) productUrl = link.url;
  }
  return {
    id: record.id,
    asin: record.asin,
    title: record.title,
    specs: record.specs,
    price: getPrice(record, input),
    productUrl,
  };
}

function buildRecommendation(
  record: ListingRecord,
  current: AnalysisResponse,
  input: DomainInput,
  currentPrice: Fraction | null,
): Candidate | null {
  if (!isComparablePaperSpecs(record.specs) || record.specs.weightLb !== current.specs?.weightLb) return null;

  const { rating, evidence } = evaluateEvidence(record, input.profile, input.now);
  if (!rating) return null;
  const gradeIndex = GRADES.indexOf(rating.grade);
  if (current.rating && gradeIndex >= GRADES.indexOf(current.rating.grade)) return null;
  if (!current.rating && (gradeIndex > GRADES.indexOf('B') || evidence.status !== 'verified')) return null;

  const product = getProduct(record, input);
  const premium = currentPrice && product.price
    ? difference(normalizedPrice(product.price.totalCents, record.specs), currentPrice)
    : null;
  const highPremium = premium !== null && currentPrice !== null && (
    compareFractions(premium, { numerator: 200n, denominator: 1n }) > 0
    || compareFractions(premium, { ...currentPrice, denominator: currentPrice.denominator * 2n }) > 0
  );
  let comparison: Recommendation['comparison'] = 'reference';
  if (current.rating) comparison = rating.score.min > current.rating.score.max ? 'higher' : 'overlap';

  return {
    standardProductId: record.standardProductId,
    recommendation: {
      product,
      rating,
      evidence,
      comparison,
      premiumPer500Cents: premium ? roundFraction(premium) : null,
      highPremium,
    },
  };
}

function compareCandidates(left: Candidate, right: Candidate): number {
  const a = left.recommendation;
  const b = right.recommendation;
  // Unrated items only get references. For rated items, prefer non-overlapping ranges.
  return Number(b.comparison === 'higher') - Number(a.comparison === 'higher')
    || b.rating.score.min - a.rating.score.min
    || b.evidence.coverage - a.evidence.coverage
    || (a.product.id < b.product.id ? -1 : Number(a.product.id > b.product.id));
}

export function analyze(input: DomainInput): AnalysisResponse {
  const { request, records, profile, now } = input;
  const visible = records.filter((record) => record.surfaces.includes(request.surface));
  const selected = visible.find((record) => record.asin === request.asin);
  const hints = request.surface === 'extension' && !records.some((record) => record.asin === request.asin)
    ? request.hints
    : undefined;
  const category = selected?.category ?? hints?.category ?? 'unknown';
  const specs = selected?.specs ?? hints?.specs ?? null;
  const response: AnalysisResponse = {
    marketplace: AMAZON_US,
    ratingVersion: input.profile.version,
    asin: request.asin,
    state: 'unrecognized',
    product: null,
    specs,
    rating: null,
    evidence: null,
    recommendations: [],
  };

  if (category === 'other' || (category === COPY_PAPER && specs && !isComparablePaperSpecs(specs))) {
    return { ...response, state: 'unsupported-category' };
  }
  if (category !== COPY_PAPER) return response;
  if (!selected) response.state = 'unindexed';
  else {
    response.product = getProduct(selected, input);
    if (isComparablePaperSpecs(specs)) {
      const { evidence, rating } = evaluateEvidence(selected, profile, now);
      response.evidence = evidence;
      response.rating = rating;
    }
    response.state = response.rating ? 'rated' : 'insufficient-evidence';
  }

  if (!isComparablePaperSpecs(specs)) return response;
  const currentOffer = response.product?.price;
  const currentPrice = currentOffer ? normalizedPrice(currentOffer.totalCents, specs) : null;

  const candidates: Candidate[] = [];
  for (const record of visible) {
    if (record.asin === request.asin || record.category !== COPY_PAPER
      || (selected && record.standardProductId === selected.standardProductId)) continue;
    const candidate = buildRecommendation(record, response, input, currentPrice);
    if (candidate) candidates.push(candidate);
  }

  const seenStandardProducts = new Set<string>();
  for (const candidate of candidates.sort(compareCandidates)) {
    if (seenStandardProducts.has(candidate.standardProductId)) continue;
    seenStandardProducts.add(candidate.standardProductId);
    response.recommendations.push(candidate.recommendation);
    if (response.recommendations.length === 3) break;
  }
  return response;
}
