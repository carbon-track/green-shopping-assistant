import { PROVISIONAL_PAPER_PROFILE, type EvidenceRecord } from '../src/worker/domain';
import type { CatalogImport, ImportListing } from '../src/worker/repository';

const surfaces = ['web', 'extension'] as const;
const specs = { size: 'letter', weightLb: 20, brightness: 92, sheetCount: 500 };

export function demoCatalog(now: number, expectedGeneration: string | null = null): CatalogImport {
  const checkedAt = new Date(now).toISOString();
  function evidence(value: number, metric: string): EvidenceRecord {
    return {
      status: 'verified', value: { min: value, max: value }, checkedAt,
      sources: [{
        title: 'Synthetic teaching example',
        url: `https://evidence.example.org/ecopick-demo/${metric}`,
        tier: 'manufacturer',
        excerpt: 'Fixture data for testing the EcoPick experience.',
      }],
    };
  }

  function listing(asin: string, title: string, fiber: number | null, packaging: number | null, price: number | null): ImportListing {
    return {
      id: `ecopick:sample:${asin.toLowerCase()}`,
      standardProductId: `ecopick:sample-model:${asin.toLowerCase()}`,
      asin, title, category: 'copy-paper', specs, surfaces,
      fiber: fiber === null ? null : evidence(fiber, 'fiber'),
      packaging: packaging === null ? null : evidence(packaging, 'packaging'),
      offer: price === null ? null : { currency: 'USD', totalCents: price, checkedAt, available: true, eligible: true, surfaces },
      link: null,
    };
  }

  const baseline = listing('ZZPAPER101', 'Sample copy paper · 30% recycled fiber', 30, null, 800);
  const alternative = listing('ZZPAPER102', 'Sample copy paper · 70% recycled fiber', 70, 100, 850);
  const best = listing('ZZPAPER103', 'Sample copy paper · 100% recycled fiber', 100, 100, 1075);
  const partial = listing('ZZPAPER104', 'Sample copy paper · fiber evidence pending', null, 100, null);

  return {
    source: 'synthetic', expectedGeneration, profile: PROVISIONAL_PAPER_PROFILE,
    listings: [baseline, alternative, best, partial],
    examples: [{ asin: baseline.asin, title: 'Compare two sample papers' }, { asin: partial.asin, title: 'See evidence gaps' }],
  };
}
