import { gtin } from '../../review/model';

export const categories = {
  'copy-paper': 'Copy paper', 'air-cleaner': 'Air purifier', 'led-bulb': 'LED bulb',
  monitor: 'Monitor', refrigerator: 'Refrigerator', washer: 'Washing machine',
  'toilet-paper': 'Toilet paper', 'paper-towel': 'Paper towels', 'facial-tissue': 'Facial tissues',
  'paper-napkin': 'Paper napkins', 'trash-bag': 'Trash bags', 'food-bag': 'Food storage bags',
  'laundry-detergent': 'Laundry detergent', 'dish-soap': 'Dish soap', 'dishwasher-detergent': 'Dishwasher detergent',
  'surface-cleaner': 'Multi-surface cleaner', 'glass-cleaner': 'Glass cleaner', 'toilet-cleaner': 'Toilet cleaner',
  'fabric-softener': 'Fabric softener', 'cleaning-wipes': 'Cleaning wipes',
  shampoo: 'Shampoo', conditioner: 'Hair conditioner', 'body-wash': 'Body wash', 'hand-soap': 'Hand soap',
  toothpaste: 'Toothpaste', toothbrush: 'Toothbrush', 'baby-wipes': 'Baby wipes', diapers: 'Diapers',
  showerhead: 'Showerhead', 'bath-faucet': 'Bathroom sink faucet', 'water-bottle': 'Water bottle',
  dishwasher: 'Dishwasher', dehumidifier: 'Dehumidifier', 'window-ac': 'Window air conditioner',
  dryer: 'Clothes dryer', freezer: 'Freezer', tv: 'Television', 'ceiling-fan': 'Ceiling fan',
  vacuum: 'Vacuum cleaner', kettle: 'Electric kettle', 'coffee-maker': 'Coffee maker',
  'air-fryer': 'Air fryer', microwave: 'Microwave oven', blender: 'Blender',
  mouse: 'Computer mouse', keyboard: 'Computer keyboard', laptop: 'Laptop', tablet: 'Tablet',
  smartphone: 'Smartphone', headphones: 'Headphones', speaker: 'Speaker', 'power-bank': 'Power bank',
  'usb-charger': 'USB wall charger', printer: 'Printer', battery: 'Household batteries',
  'floor-cleaner': 'Floor cleaner', 'carpet-cleaner': 'Carpet cleaning solution', 'bathroom-cleaner': 'Bathroom cleaner',
  'stain-remover': 'Laundry stain remover', 'sponge': 'Kitchen sponge', 'food-wrap': 'Food wrap',
  'foil': 'Aluminum foil', 'cutlery': 'Disposable cutlery', 't-shirt': 'T-shirt',
  'jeans': 'Jeans', 'socks': 'Socks', 'underwear': 'Underwear',
  'leggings': 'Workout leggings', 'sneakers': 'Athletic shoes', 'bed-sheet': 'Bed sheets',
  'duvet-cover': 'Duvet cover', 'pillow': 'Bed pillow', 'bath-towel': 'Bath towel',
  'backpack': 'Backpack', 'shopping-bag': 'Reusable shopping bag', 'ro-system': 'Reverse osmosis system',
  'water-cooler': 'Water dispenser', 'vent-fan': 'Ventilation fan', 'smart-thermostat': 'Smart thermostat',
  'water-heater': 'Water heater', 'irrigation-controller': 'Irrigation controller', 'cat-litter': 'Cat litter',
  'pet-waste-bag': 'Pet waste bags', 'pet-pad': 'Pet training pads', 'pet-shampoo': 'Pet shampoo',
  smartwatch:'Smartwatch', 'e-reader':'E-reader', camera:'Digital camera', desktop:'Desktop computer',
  'game-console':'Game console', projector:'Projector', soundbar:'Soundbar',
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
  sheets: { label:'Sheets', unit:'', field:/^(?:sheet count|number of sheets|total sheets)$/, units:/^(?:sheets?|count)?$/i, max:100000 },
  rolls: { label:'Rolls', unit:'', field:/^(?:number of rolls|roll count)$/, units:/^(?:rolls?|count)?$/i, max:1000 },
  ply: { label:'Ply', unit:'', field:/^(?:ply rating|number of plies|ply)$/, units:/^(?:-?\s*ply)?$/i, max:10 },
  pcr: { label:'Post-consumer content', unit:'%', field:/^(?:product )?post[- ]consumer (?:recycled |recovered )?(?:fiber|fibre|content|material|plastic)(?: content)?(?: percentage)?$/, units:/^%$/, max:100 },
  gallons: { label:'Bag capacity', unit:'gal', field:/^(?:bag )?capacity$/, units:/^gal(?:lons?)?$/i, max:200 },
  loads: { label:'Loads', unit:'', field:/^(?:number of (?:loads|washes)|load count|wash count)$/, units:/^(?:loads?|washes|count)?$/i, max:1000 },
  volume: { label:'Volume', unit:'mL', field:/^(?:item volume|liquid volume|volume|unit count|capacity|bottle volume)$/, units:/^(?:ml|millilit(?:er|re)s?)$/i, max:50000 },
  grams: { label:'Net weight', unit:'g', field:/^(?:net weight|unit count)$/, units:/^g(?:rams?)?$/i, max:50000 },
  flow: { label:'Flow rate', unit:'gpm', field:/^(?:(?:maximum|max\.?|rated|water) )?flow rate$/, units:/^(?:gpm|gal(?:lons?)?\s*(?:\/|per)\s*(?:min|minute))$/i, max:20 },
  settings: { label:'Place settings', unit:'', field:/^(?:capacity|place settings|number of place settings)$/, units:/^place settings?$/i, max:30 },
  pints: { label:'Moisture removal', unit:'pt/day', field:/^(?:dehumidification capacity|moisture removal|capacity)$/, units:/^p(?:in)?ts?\s*(?:\/|per)\s*(?:day|24\s*(?:h|hours?))$/i, max:1000 },
  ief: { label:'Integrated energy factor', unit:'L/kWh', field:/^(?:integrated energy factor(?: \(ief\))?|ief)$/, units:/^l\s*\/\s*kwh$/i, max:20 },
  cooling: { label:'Cooling capacity', unit:'BTU/h', field:/^(?:cooling (?:power|capacity)|cooling capacity rating)$/, units:/^btu(?:s)?(?:\s*(?:\/|per)\s*(?:h|hr|hour))?$/i, max:60000 },
  ceer: { label:'CEER', unit:'BTU/Wh', field:/^(?:combined energy efficiency ratio(?: \(ceer\))?|ceer)$/, units:/^(?:btu\/wh)?$/i, max:50 },
  airflow: { label:'Airflow', unit:'cfm', field:/^air ?flow(?: capacity| rate)?$/, units:/^(?:cfm|cubic feet per minute)$/i, max:60000 },
  mah: { label:'Battery capacity', unit:'mAh', field:/^(?:battery capacity|battery cell capacity)$/, units:/^(?:mah|milliamp(?:ere)? hours?)$/i, max:200000 },
  wh: { label:'Battery energy', unit:'Wh', field:/^(?:battery capacity|battery energy|lithium battery energy content)$/, units:/^(?:wh|watt[- ]?hours?)$/i, max:3000 },
  hours: { label:'Listed battery life', unit:'h', field:/^(?:battery life|average battery life(?: \(in hours\))?|playtime)$/, units:/^(?:h|hrs?|hours?)$/i, max:50000 },
  cotton: { label:'Cotton', unit:'%', field:/^cotton (?:content|percentage)$/, units:/^%$/, max:100 },
  polyester: { label:'Polyester', unit:'%', field:/^polyester (?:content|percentage)$/, units:/^%$/, max:100 },
  gpd: { label:'Daily output', unit:'gal/day', field:/^(?:daily production rate|production rate|filtration capacity|capacity)$/, units:/^(?:gpd|gal(?:lons?)?\s*(?:\/|per)\s*day)$/i, max:10000 },
  daily: { label:'Daily energy', unit:'kWh/day', field:/^daily energy (?:use|consumption)$/, units:/^kwh(?:\s*(?:\/|per)\s*day)?$/i, max:100 },
  uef: { label:'Uniform energy factor', unit:'', field:/^(?:uniform energy factor(?: \(uef\))?|uef)$/, units:/^$/, max:10 },
  zones: { label:'Zones', unit:'', field:/^(?:number of zones|zone count)$/, units:/^(?:zones?)?$/i, max:256 },
} satisfies Record<string, Metric>;

export type MetricKey = keyof typeof metrics;
const tissue: MetricKey[] = ['pcr','sheets','ply','rolls','count'];
const packaged: MetricKey[] = ['volume','grams','count'];
const wash: MetricKey[] = ['loads',...packaged];
const electronic: MetricKey[] = ['hours','wh','mah','watts'];
const screen: MetricKey[] = ['inches',...electronic];
const fabric: MetricKey[] = ['cotton','polyester','grams','count'];
export const fields: Record<Category, MetricKey[]> = {
  'copy-paper': [], 'air-cleaner':['area','cadr','watts','annual'],
  'led-bulb':['lumens','watts','life','count'], monitor:['inches','watts','standby','annual'],
  refrigerator:['capacity','annual'], washer:['capacity','annual','water'],
  'toilet-paper':tissue, 'paper-towel':tissue, 'facial-tissue':tissue, 'paper-napkin':tissue,
  'trash-bag':['pcr','gallons','count'], 'food-bag':['count'],
  'laundry-detergent':wash, 'dish-soap':packaged, 'dishwasher-detergent':wash,
  'surface-cleaner':packaged, 'glass-cleaner':packaged, 'toilet-cleaner':packaged,
  'fabric-softener':wash, 'cleaning-wipes':['count'],
  shampoo:packaged, conditioner:packaged, 'body-wash':packaged, 'hand-soap':packaged,
  toothpaste:packaged, toothbrush:['count','hours'], 'baby-wipes':['count'], diapers:['count'],
  showerhead:['flow'], 'bath-faucet':['flow'], 'water-bottle':['volume','count'],
  dishwasher:['annual','water','settings'], dehumidifier:['ief','pints','watts','area'],
  'window-ac':['ceer','cooling','annual','watts'], dryer:['capacity','annual','watts'],
  freezer:['capacity','annual'], tv:['inches','watts','standby','annual'], 'ceiling-fan':['airflow','watts'],
  vacuum:['watts','hours','wh'], kettle:['volume','watts'], 'coffee-maker':['volume','watts'],
  'air-fryer':['watts'], microwave:['capacity','watts'], blender:['volume','watts'],
  mouse:electronic, keyboard:electronic, laptop:screen, tablet:screen, smartphone:screen, headphones:electronic,
  speaker:electronic, 'power-bank':['wh','mah','watts'], 'usb-charger':['watts'], printer:['watts','standby','annual'],
  battery:['mah','wh','count'],
  'floor-cleaner':packaged, 'carpet-cleaner':packaged, 'bathroom-cleaner':packaged,
  'stain-remover':packaged, 'sponge':['count'], 'food-wrap':['rolls','count'],
  'foil':['rolls','count'], 'cutlery':['count'], 't-shirt':fabric,
  'jeans':fabric, 'socks':fabric, 'underwear':fabric,
  'leggings':fabric, 'sneakers':fabric, 'bed-sheet':fabric,
  'duvet-cover':fabric, 'pillow':fabric, 'bath-towel':fabric,
  'backpack':fabric, 'shopping-bag':fabric, 'ro-system':['gpd','watts'],
  'water-cooler':['daily','watts','annual'], 'vent-fan':['airflow','watts'], 'smart-thermostat':['standby','watts'],
  'water-heater':['uef','annual','watts'], 'irrigation-controller':['zones','watts'], 'cat-litter':['grams','count'],
  'pet-waste-bag':['rolls','count'], 'pet-pad':['count'], 'pet-shampoo':packaged,
  smartwatch:screen, 'e-reader':screen, camera:electronic,
  desktop:['watts','standby','annual'], 'game-console':['watts','standby','annual','wh','hours'],
  projector:['watts','standby','annual','life'], soundbar:['watts','standby','annual'],
};

const integral = new Set<MetricKey>(['sheets','rolls','ply','settings','loads','count','zones']);
export function validMetric(key: MetricKey, value: number) {
  return Number.isFinite(value) && (key === 'pcr' ? value >= 0 : value > 0)
    && value <= metrics[key].max && (!integral.has(key) || Number.isSafeInteger(value));
}

export function validSpecs(category: Category, specs: Record<string, number>): boolean {
  if (category === 'copy-paper') {
    if (!Object.keys(specs).length) return true;
    return Object.keys(specs).length === 3 && Number.isFinite(specs.weightLb) && specs.weightLb > 0
      && Number.isFinite(specs.brightness) && specs.brightness >= 92
      && Number.isSafeInteger(specs.sheetCount) && specs.sheetCount > 0 && specs.sheetCount % 500 === 0;
  }
  if ((specs.cotton ?? 0) + (specs.polyester ?? 0) > 100) return false;
  return Object.entries(specs).every(([k,v]) => fields[category].some(key =>
    key === k && validMetric(key,v)));
}

export function describeProduct(product: Product): string[] {
  const { specs, category } = product;
  const parts: string[] = [];
  if (category === 'copy-paper' && specs.sheetCount) {
    parts.push('US Letter', specs.weightLb + ' lb', specs.brightness + ' bright', specs.sheetCount + ' sheets');
  }
  for (const key of fields[category]) {
    const metric = metrics[key];
    if (specs[key] !== undefined) parts.push((metric.label + ' ' + specs[key] + ' ' + metric.unit).trim());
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
