import sample from '../docs/acceptance/amazon-us-letter-catalog.json';
import { blank, type Product } from './model';

// Provisional carton UPCs from docs/acceptance/2026-12-12-data-sources.md.
const cartonLeads: Record<string, string> = { B00U0377LW: '780366067106', B000GLU6AW: '842356069221' };

// Preserve desk research separately from human identity decisions.
export const seeds: Product[] = [
  ...sample.products.map((p): Product => {
    const sources = (ids?: string[]) => (ids ?? []).map(key => sample.sources[key as keyof typeof sample.sources]);
    const fiber = sources(p.fiber?.sources);
    const wrap = sources(p.packaging?.sources);
    return {
      version: 0, savedAt: null,
      draft: { ...blank(), name: p.title, asin: p.asin, brand: p.brand, mpn: p.mpn,
        sheets: String(p.sheetCount), barcode: cartonLeads[p.asin] ?? '', source: p.matchSources[0] ?? '',
        pcr: p.fiber ? String(p.fiber.value) : '', fiberUrl: fiber[0]?.url ?? '',
        packaging: p.packaging ? (p.packaging.value === 0 ? 'plastic' : 'plastic-free') : 'unknown',
        packagingUrl: wrap[0]?.url ?? '' },
      research: { note: p.note, matches: p.matchSources, evidence: [...new Set([...fiber, ...wrap])], checkedAt: sample.checkedAt },
    };
  }),
  ...sample.candidates.map((p): Product => ({
    version: 0, savedAt: null,
    draft: { ...blank(), asin: p.asin, name: p.name, sheets: String(p.sheets), source: p.source },
    research: { note: p.note, matches: [p.source], evidence: [], checkedAt: sample.checkedAt },
  })),
];
