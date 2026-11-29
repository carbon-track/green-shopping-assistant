import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { COPY_PAPER, type EvidenceSource, type ExampleProduct, type Grade } from '../src/shared/contracts';
import { PAPER_PROFILE_V1, PROVISIONAL_PAPER_PROFILE, type EvidenceRecord } from '../src/worker/domain';
import type { CatalogImport, ImportListing } from '../src/worker/repository';

interface Claim {
  value: number;
  sources: string[];
}

export interface AcceptanceProduct {
  asin: string;
  title: string;
  brand: string;
  mpn: string;
  sheetCount: number;
  brightness: number;
  fiber: Claim | null;
  packaging: Claim | null;
  expected: { grade: Grade; min: number; max: number } | null;
  note: string;
}

interface AcceptanceData {
  checkedAt: string;
  sources: Record<string, EvidenceSource>;
  products: AcceptanceProduct[];
}

export interface RealCatalogOptions {
  /** Publish under the formal rule 1.0.0 as an approved catalog. Otherwise a staging draft under rule 0.1.0. */
  approved?: boolean;
  expectedGeneration?: string | null;
  reviewer?: string;
  /** ASINs to leave out, for example while their Amazon.com listing is being rechecked. */
  exclude?: readonly string[];
}

const DEFAULT_REVIEWER = 'EcoPick desk review 2026-11-26';
const EXAMPLES: ExampleProduct[] = [
  { asin: 'B000GLU6AW', title: 'Boise ASPEN 100' },
  { asin: 'B079DH1YGT', title: 'Hammermill Great White 30' },
  { asin: 'B000J05ETS', title: 'Boise X-9' },
];

export function readAcceptanceData(): AcceptanceData {
  const file = fileURLToPath(import.meta.resolve('../docs/acceptance/amazon-us-letter-catalog.json'));
  return JSON.parse(readFileSync(file, 'utf8')) as AcceptanceData;
}

/** The reviewed products that produced a rating in the 2026-11-26 desk review. */
export function ratedProducts(data = readAcceptanceData()): AcceptanceProduct[] {
  return data.products.filter((product) => product.expected !== null);
}

export function realCatalog(options: RealCatalogOptions = {}, data = readAcceptanceData()): CatalogImport {
  const reviewer = options.reviewer ?? DEFAULT_REVIEWER;

  function evidence(claim: Claim | null, scope: 'mpn' | 'asin', scopeId: string): EvidenceRecord | null {
    if (!claim) return null;
    return {
      status: 'verified',
      value: { min: claim.value, max: claim.value },
      checkedAt: data.checkedAt,
      sources: claim.sources.map((id) => {
        const source = data.sources[id];
        if (!source) throw new Error(`Missing source: ${id}`);
        return source;
      }),
      review: { reviewer, scope, scopeId },
    };
  }

  const excluded = new Set(options.exclude?.map((asin) => asin.toUpperCase()));
  const listings: ImportListing[] = ratedProducts(data).filter(({ asin }) => !excluded.has(asin)).map((product) => ({
    id: `ecopick:listing:${product.asin.toLowerCase()}`,
    asin: product.asin,
    title: product.title,
    // The importer derives the standard product ID from brand and MPN.
    standardProductId: 'derived-from-identity',
    productIdentity: { brand: product.brand, mpn: product.mpn },
    category: COPY_PAPER,
    specs: { size: 'letter', weightLb: 20, brightness: product.brightness, sheetCount: product.sheetCount },
    surfaces: ['web', 'extension'],
    fiber: evidence(product.fiber, 'mpn', product.mpn),
    packaging: evidence(product.packaging, 'asin', product.asin),
    // No quote or outbound link has display authorization yet.
    offer: null,
    link: null,
  }));

  return {
    source: options.approved ? 'approved' : 'synthetic',
    expectedGeneration: options.expectedGeneration ?? null,
    profile: options.approved ? PAPER_PROFILE_V1 : PROVISIONAL_PAPER_PROFILE,
    listings,
    examples: EXAMPLES.filter(({ asin }) => !excluded.has(asin)),
  };
}
