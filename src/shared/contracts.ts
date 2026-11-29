export const AMAZON_US = 'amazon-us' as const;
export const COPY_PAPER = 'copy-paper' as const;

export type Marketplace = typeof AMAZON_US;
export type Surface = 'web' | 'extension';
export type Grade = 'A' | 'B' | 'C' | 'D' | 'E';
export type ProductCategory = typeof COPY_PAPER | 'other' | 'unknown';
export type EvidenceMetric = 'post-consumer-fiber' | 'plastic-free-packaging';
export type EvidenceStatus = 'verified' | 'partial' | 'insufficient' | 'under-review';
export type MetricStatus = 'verified' | 'missing' | 'expired' | 'withdrawn' | 'conflicted';

export interface PaperSpecs {
  size: string;
  weightLb: number;
  brightness: number;
  sheetCount: number;
}

export interface ProductHints {
  category: ProductCategory;
  specs?: PaperSpecs;
}

export interface AnalysisRequest {
  marketplace: Marketplace;
  asin: string;
  surface: Surface;
  hints?: ProductHints;
}

export type AnalysisState =
  | 'rated'
  | 'insufficient-evidence'
  | 'unindexed'
  | 'unrecognized'
  | 'unsupported-category';

export interface EvidenceSource {
  title: string;
  url: string;
  tier: 'certification' | 'manufacturer' | 'listing';
  excerpt?: string;
}

export interface Interval {
  min: number;
  max: number;
}

export interface MetricResult {
  metric: EvidenceMetric;
  weight: number;
  status: MetricStatus;
  value: Interval | null;
  checkedAt: string | null;
  sources: EvidenceSource[];
}

export interface EvidenceSummary {
  status: EvidenceStatus;
  coverage: number;
  metrics: MetricResult[];
}

export interface Rating {
  profileId: string;
  profileName: string;
  profileVersion: string;
  revisionId: string;
  provisional: boolean;
  score: Interval;
  grade: Grade;
  upperGrade: Grade;
}

export interface Price {
  currency: 'USD';
  totalCents: number;
  per500Cents: number;
  checkedAt: string;
}

export interface ProductSummary {
  id: string;
  asin: string;
  title: string;
  specs: PaperSpecs | null;
  price: Price | null;
  productUrl: string | null;
}

export interface Recommendation {
  product: ProductSummary;
  rating: Rating;
  evidence: EvidenceSummary;
  comparison: 'higher' | 'overlap' | 'reference';
  premiumPer500Cents: number | null;
  highPremium: boolean;
}

export interface AnalysisResponse {
  marketplace: Marketplace;
  asin: string;
  ratingVersion: string;
  state: AnalysisState;
  product: ProductSummary | null;
  specs: PaperSpecs | null;
  rating: Rating | null;
  evidence: EvidenceSummary | null;
  recommendations: Recommendation[];
}

export interface ApiErrorResponse {
  error: { code: string; message: string };
}

export interface ExampleProduct {
  asin: string;
  title: string;
}

export interface ExamplesResponse {
  examples: ExampleProduct[];
  methodology: Methodology | null;
}

export interface Methodology {
  version: string;
  fiberWeight: number;
  packagingWeight: number;
  /** Lowest score for each grade. Anything below D is E. */
  thresholds: Record<Exclude<Grade, 'E'>, number>;
}
