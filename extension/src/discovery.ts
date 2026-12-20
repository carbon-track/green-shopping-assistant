import { gtin } from '../../review/model';
import { parsePaperHints } from './amazon-page';

import { fields, metrics, type Metric, type Product, type Category } from '../../src/shared/products';
export { categories, describeProduct, type Category, type Product } from '../../src/shared/products';
export type Row = [string, string];
export type Discovery = { category: Category; issue: string } | { category: Category; product: Product };

const clean = (s: string) => s.replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/\s+/g,' ').trim();

export function readRows(root: Document): Row[] {
  const rows: Row[] = [];
  for (const row of root.querySelectorAll([
    '#productOverview_feature_div tr', '#productDetails_techSpec_section_1 tr', '#productDetails_techSpec_section_2 tr',
    '#productDetails_detailBullets_sections1 tr', '#detailBullets_feature_div li',
    '#prodDetails tr', '#productDetails_feature_div tr', '#productFactsDesktop_feature_div tr',
    '#productDetails_expanderTables_depthLeftSections tr', '#productDetails_expanderTables_depthRightSections tr',
  ].join(', '))) {
    const label = row.querySelector('th, td, .a-text-bold');
    if (label?.closest('tr, li') !== row) continue;
    const value = label.nextElementSibling;
    if (!label?.textContent || !value?.textContent) continue;
    rows.push([clean(label.textContent).replace(/\s*:$/, '').toLowerCase(), clean(value.textContent)]);
  }
  return rows;
}

function identify(title: string, type: string): Category | null {
  const text = title + ' ' + type;
  // Accessories often mention the host product before its own name.
  if (/\b(?:replacement (?:parts?|filters?)|filter replacements?|filters? (?:for|compatible)|water filters?|air purifier filters?|screen protectors?|monitor (?:arms?|mounts?|stands?|risers?)|power cords?|adapters?|repair kits?|hoses?|gaskets?|shelves|shelf|organizers?|sockets?|converters?|detergent|cleaning tablets?|bundles?)\b/i.test(text)) return null;
  if (/\b(?:covers?|mounts?|stands?|filters?|parts?|accessories|kits?|remote controls?) (?:for|compatible with)\b/i.test(text)
    || /\b(?:washing machine|fridge|refrigerator|air purifier) (?:covers?|parts?|accessories|cleaners?)\b/i.test(text)) return null;
  const matches: Category[] = [];
  if (/\b(?:copy|multi[- ]?purpose|printer|printing) paper\b/i.test(text)) matches.push('copy-paper');
  if (/\bair (?:purifiers?|cleaners?)\b/i.test(text) && !/\bfilters?\b/i.test(type)) matches.push('air-cleaner');
  if (/\bled\b/i.test(text) && /\bbulbs?\b/i.test(text)) matches.push('led-bulb');
  const display = /\b(?:computer|gaming|desktop|portable|lcd|oled|ips|uhd|fhd|curved|[0-9]+[- ]?(?:hz|inch)|[48]k)\b|\d["″]/i;
  if (/\bmonitors?\b/i.test(text) && !/\b(?:baby|blood|heart|health|audio|security|patient|glucose|power monitor|air quality)\b/i.test(text)
    && (display.test(text) || /^monitors?$/i.test(type) || /^monitor$/i.test(title))) matches.push('monitor');
  if (/\b(?:refrigerators?|fridges?)\b/i.test(text)) matches.push('refrigerator');
  if (/\b(?:washing machines?|clothes washers?|(?:front|top)[- ]load(?:ing)? washers?|(?:portable|compact|automatic) washers?)\b/i.test(text)
    && !/\b(?:dryer|pressure|dishwasher)\b/i.test(text)) matches.push('washer');
  return matches.length === 1 ? matches[0] : null;
}

function measure(rows: Row[], metric: Metric): number | undefined {
  const values = new Set<number>();
  for (const [label, text] of rows) {
    if (!metric.field.test(label)) continue;
    const match = text.match(/^((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(.*)$/);
    if (!match) return;
    const unit = match[2].trim();
    if (!metric.units.test(unit)
      && !(label.startsWith('annual ') && /^(?:kwh|kilowatt[- ]?hours?)$/i.test(unit))
      && !(label.endsWith('per cycle') && /^gal(?:lons?)?$/i.test(unit))) return;
    const value = Number(match[1].replaceAll(',',''));
    if (value <= 0 || value > metric.max) return;
    values.add(value);
  }
  return values.size === 1 ? [...values][0] : undefined;
}

export function discover(title: string, rows: Row[], asin: string, hover = false): Discovery | null {
  const data: Row[] = rows.map(([k,v]) => [k.toLowerCase(), v.trim()]);
  const values = (label: RegExp) => data.filter(([k,v]) => label.test(k) && v).map(([,v]) => v);
  const category = identify(clean(title), values(/^(?:item type name|paper type)$/).join(' '));
  if (!category) return null;
  const issue = (message: string) => ({ category, issue: message });
  const ids = values(/^asin$/);
  if (hover || !ids.length || ids.some(id => id.toUpperCase() !== asin)) {
    return issue('Waiting for details for the selected ASIN.');
  }

  const brands = values(/^brand(?: name)?$/);
  const numbers = values(/^(?:item )?model number$/);
  const models = numbers.length ? numbers : values(/^model$/);
  const codes = values(/^(?:upc|gtin|ean|global trade identification number)$/);
  const conflicts = (items: string[]) => items.some(s => /^(?:n\/?a|unknown|not applicable|none)$|:\/\//i.test(s) || s.length > 120 || s.toLowerCase() !== items[0].toLowerCase());
  if (conflicts(brands) || conflicts(models) || codes.some(code => !gtin(code) || gtin(code) !== gtin(codes[0]))) {
    return issue('Check the brand, model and barcode for this variant.');
  }

  if (category === 'air-cleaner' && (/\b(?:pack of (?:[2-9]|\d{2,})|(?:[2-9]|\d{2,})[- ]?packs?|multi[- ]?pack)\b/i.test(title)
    || values(/^(?:number of (?:packs|items)|unit count|item package quantity)$/).some(s => !/^1(?:\.0+)?(?:\s+Count)?$/i.test(s)))) {
    return issue('Check a single air purifier.');
  }
  const specs: Record<string, number> = {};
  if (category === 'copy-paper') {
    const hints = parsePaperHints(title, new Map(data));
    if (hints?.category !== 'copy-paper') return issue('Check for white US Letter copy paper.');
    if (hints.specs) {
      const {weightLb, brightness, sheetCount} = hints.specs;
      Object.assign(specs, {weightLb, brightness, sheetCount});
    }
  }
  for (const key of fields[category]) {
    const n = measure(data, metrics[key]);
    if (n !== undefined) specs[key] = n;
  }
  // Some pages label the replacement wattage as actual power in another row.
  if (category === 'led-bulb' && specs.watts && data.some(([k,v]) =>
    /^(?:incandescent )?wattage equivalent$/.test(k) && Number.parseFloat(v) === specs.watts)) {
    delete specs.watts;
  }
  return { category, product: { asin, category, brand: brands[0] ?? '', model: models[0] ?? '',
    barcode: codes[0] ?? '', specs } };
}
