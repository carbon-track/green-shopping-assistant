import { gtin } from '../../review/model';

export const categories = {
  'copy-paper': 'Copy paper', 'air-cleaner': 'Air purifier', 'led-bulb': 'LED bulb',
  monitor: 'Monitor', refrigerator: 'Refrigerator', washer: 'Washing machine',
};
export type Category = keyof typeof categories;
export type Product = {
  asin: string;
  category: Category;
  brand: string;
  model: string;
  barcode: string;
  specs: Record<string, number>;
};
export interface Metric {
  label: string;
  unit: string;
  field: RegExp;
  units: RegExp;
  max: number;
}

export const metrics = {
  watts: { label:'Power', unit:'W', field:/^(?:wattage|power consumption|operating power|rated power)$/, units:/^w(?:atts?)?$/i, max:5000 },
  lumens: { label:'Light output', unit:'lm', field:/^(?:brightness|luminous flux|light output)$/, units:/^(?:lm|lumens?)$/i, max:100000 },
  life: { label:'Rated life', unit:'h', field:/^(?:average life|lifespan|rated life)$/, units:/^(?:h|hrs?|hours?)$/i, max:200000 },
  inches: { label:'Screen', unit:'in', field:/^(?:screen size|standing screen display size|display size)$/, units:/^(?:in(?:ch(?:es)?)?|")$/i, max:150 },
  standby: { label:'Standby', unit:'W', field:/^(?:standby (?:power|power consumption)|power consumption \(standby\))$/, units:/^w(?:atts?)?$/i, max:100 },
  annual: { label:'Annual energy', unit:'kWh/yr', field:/^(?:annual energy consumption|annual energy use|energy consumption)$/, units:/^(?:kwh|kilowatt[- ]?hours?)\s*(?:(?:\/|per)\s*(?:yr|year)|annually)$/i, max:10000 },
  capacity: { label:'Capacity', unit:'ft³', field:/^(?:capacity|total capacity|drum capacity)$/, units:/^(?:cu\.?\s*ft\.?|cubic feet|ft³|ft3)$/i, max:100 },
  water: { label:'Water per cycle', unit:'gal', field:/^water (?:consumption|use|usage)(?: per cycle)?$/, units:/^gal(?:lons?)?\s*(?:\/|per)\s*cycle$/i, max:200 },
  area: { label:'Coverage', unit:'ft²', field:/^(?:floor area|room size|coverage area)$/, units:/^(?:sq\.?\s*ft\.?|square feet|ft²|ft2)$/i, max:20000 },
  cadr: { label:'Smoke CADR', unit:'cfm', field:/^(?:smoke cadr|smoke clean air delivery rate)$/, units:/^(?:cfm|cubic feet per minute)$/i, max:5000 },
  count: { label:'Units', unit:'', field:/^unit count$/, units:/^count$/i, max:1000 },
} satisfies Record<string, Metric>;

export const fields: Record<Category, (keyof typeof metrics)[]> = {
  'copy-paper': [], 'air-cleaner':['area','cadr','watts','annual'],
  'led-bulb':['lumens','watts','life','count'], monitor:['inches','watts','standby','annual'],
  refrigerator:['capacity','annual'], washer:['capacity','annual','water'],
};

export function validSpecs(category: Category, specs: Record<string, number>): boolean {
  if (category === 'copy-paper') {
    if (!Object.keys(specs).length) return true;
    return Object.keys(specs).length === 3 && Number.isFinite(specs.weightLb) && specs.weightLb > 0
      && Number.isFinite(specs.brightness) && specs.brightness >= 92
      && Number.isSafeInteger(specs.sheetCount) && specs.sheetCount > 0 && specs.sheetCount % 500 === 0;
  }
  return Object.entries(specs).every(([k,v]) => fields[category].some(key =>
    key === k && Number.isFinite(v) && v > 0 && v <= metrics[key].max));
}

export function describeProduct(product: Product): string[] {
  const { specs, category } = product;
  const parts: string[] = [];
  if (category === 'copy-paper' && specs.sheetCount) {
    parts.push('US Letter', specs.weightLb + ' lb', specs.brightness + ' bright', specs.sheetCount + ' sheets');
  }
  for (const key of fields[category]) {
    const metric = metrics[key];
    if (specs[key]) parts.push((metric.label + ' ' + specs[key] + ' ' + metric.unit).trim());
  }
  if (category === 'led-bulb' && specs.lumens && specs.watts) {
    parts.push('Calculated efficacy ' + Number((specs.lumens / specs.watts).toFixed(1)) + ' lm/W');
  }
  return parts;
}

export type Pending = Product & { source: 'amazon-us'; status: 'pending'; savedAt: string };

export function canSave(p: Product): boolean {
  return !!(p.brand && (p.model || p.barcode)) || (p.category === 'copy-paper' && !!p.specs.sheetCount);
}

export function validProduct(value: unknown): value is Product {
  if (!value || typeof value !== 'object') return false;
  const p = value as Product;
  return typeof p.asin === 'string' && /^[A-Z0-9]{10}$/.test(p.asin)
    && typeof p.category === 'string' && Object.hasOwn(categories, p.category)
    && [p.brand,p.model,p.barcode].every(s => typeof s === 'string' && s.trim() === s && s.length <= 120)
    && (!p.barcode || gtin(p.barcode) !== null)
    && !!p.specs && typeof p.specs === 'object' && !Array.isArray(p.specs)
    && validSpecs(p.category, p.specs)
    && canSave(p);
}

// Keep one observation per ASIN. A later partial render must never erase earlier fields.
export function reconcile(current: Pending | undefined, p: Product, now: string): Pending | 'conflict' | 'unchanged' {
  const {asin, category, brand, model, barcode, specs} = p;
  if (current) {
    if (current.category !== category || (current.barcode && barcode && gtin(current.barcode) !== gtin(barcode))
      || (['brand','model'] as const).some(k => current[k] && p[k] && current[k].toLowerCase() !== p[k].toLowerCase())
      || Object.entries(specs).some(([k,v]) => current.specs[k] !== undefined && current.specs[k] !== v)) return 'conflict';
    if ((current.brand || !brand) && (current.model || !model) && (current.barcode || !barcode)
      && Object.keys(specs).every(k => current.specs[k] !== undefined)) return 'unchanged';
  }
  return { asin, category, brand: current?.brand || brand, model: current?.model || model,
    barcode: current?.barcode || barcode, specs: {...current?.specs, ...specs},
    savedAt: now, source:'amazon-us', status:'pending' };
}
