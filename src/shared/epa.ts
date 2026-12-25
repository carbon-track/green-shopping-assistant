import { gtin } from '../../review/model';
import type { Candidate } from './claims';
import type { Product } from './products';
import { CANDIDATES_V1, SHOPPING_REFERENCES_V1 } from '../worker/domain';

export type Lead = Omit<Candidate,'snapshot'> & {
  codes?: string[];
  flow?: number;
  zones?: number;
};
export const waterCategories = ['showerhead','bath-faucet','irrigation-controller','ro-system'] as const;
export const sectors = {
  'All-Purpose Cleaners':'surface-cleaner',
  'Carpet Care Products : Carpet Cleaners':'carpet-cleaner',
  'Automatic Dishwasher Products':'dishwasher-detergent',
  'Dish Soaps':'dish-soap',
  'Floor Care Products : Floor Cleaners':'floor-cleaner',
  'Window/Glass Cleaners':'glass-cleaner',
  'Toilet Bowl Cleaners':'toilet-cleaner',
  'Tub/Tile Cleaners':'bathroom-cleaner',
  'Laundry Products : Laundry Detergents':'laundry-detergent',
  'Laundry Products : Fabric Softeners':'fabric-softener',
  'Laundry Products : Pre-Treaters':'stain-remover',
  'Hand Soaps':'hand-soap',
} as const satisfies Record<string,Product['category']>;

export function candidateKey({category,brand,model,barcode}: Pick<Product,'category'|'brand'|'model'|'barcode'>) {
  if ((waterCategories as readonly string[]).includes(category)) {
    if (!brand.trim() || !model.trim()) return null;
    return JSON.stringify([category,brand.trim().toLowerCase(),model.trim().toLowerCase()]);
  }
  const code = gtin(barcode);
  return code && (Object.values(sectors) as string[]).includes(category) ? JSON.stringify([category,code]) : null;
}

export function recentSnapshot(date:string, now = Date.now()) {
  const parsed = Date.parse(date + 'T00:00:00Z');
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0,10) === date
    && parsed <= now && now - parsed < CANDIDATES_V1.maxAgeDays * 86400000;
}

export function matchLead(lead:Lead|undefined,p:Product,snapshot:string): Candidate|undefined {
  if (!lead || (lead.codes && p.barcode && !lead.codes.includes(gtin(p.barcode) ?? ''))
      || (p.specs.flow !== undefined && lead.flow !== p.specs.flow)
      || (p.specs.zones !== undefined && lead.zones !== p.specs.zones)) return;
  return {kind:lead.kind, name:lead.name, url:lead.url, detail:lead.detail, snapshot};
}

export const waterPages = {
  'bath-faucet':'BathroomSinkAccessories', showerhead:'Showerhead',
  'irrigation-controller':'IrrigationController', 'ro-system':'ReverseOsmosisSystems',
} as const;

// The extension contains no submissions, raw source rows, reviewer notes or arbitrary URLs.
// WaterSense stores a measurement and optional GTINs. Safer Choice stores a name and EPA record ID.
export type PublicIndex = {version:string;snapshot:string;items:Record<string,[string,string?]>};

export function localCandidate(index:PublicIndex,p:Product,now=Date.now()): Candidate|undefined {
  if (index.version !== SHOPPING_REFERENCES_V1.indexVersion || !recentSnapshot(index.snapshot,now)) return;
  const key = candidateKey(p);
  if (!key) return;
  const row = index.items[key];
  if (!Array.isArray(row) || !row[0]) return;
  const [value,id] = row;
  if (Object.hasOwn(waterPages,p.category)) {
    const page = waterPages[p.category as keyof typeof waterPages];
    return matchLead({
      kind:'watersense',name:p.brand+' '+p.model, detail:value,codes:id?.split(' '),
      flow:value.endsWith(' gpm') ? Number.parseFloat(value) : undefined,
      zones:value.endsWith(' zones') ? Number.parseFloat(value) : undefined,
      url:'https://lookforwatersense.epa.gov/products/Product-Search-Results-'+page+'.html',
    },p,index.snapshot);
  }
  if (!id || !/^[a-zA-Z0-9]+$/.test(id)) return;
  return {kind:'safer-choice',name:value,detail:'UPC / GTIN '+p.barcode,
    url:'https://www.epa.gov/saferchoice/products#search='+id,snapshot:index.snapshot};
}
