import { identify } from './categories';
import { gtin } from '../../review/model';
import { parsePaperHints } from './amazon-page';

import { fields, metrics, validMetric, type MetricKey, type Product, type Category } from '../../src/shared/products';
export { categories, describeProduct, type Category, type Product } from '../../src/shared/products';
export type Row = [string, string];
export type Discovery = { category: Category; issue: string } | { category: Category; product: Product };

const clean = (s: string) => s.replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/[\u2010\u2011]/g,'-').replace(/\s+/g,' ').trim();

export function readRows(root: Document): Row[] {
  const rows: Row[] = [];
  for (const row of root.querySelectorAll([
    '#productOverview_feature_div tr', '#productDetails_techSpec_section_1 tr', '#productDetails_techSpec_section_2 tr',
    '#productDetails_detailBullets_sections1 tr', '#detailBullets_feature_div li',
    '#prodDetails tr', '#productDetails_feature_div tr', '#productFactsDesktop_feature_div tr', '#productDetails_detailBullets_sections2 tr',
    '#productDetails_expanderTables_depthLeftSections tr', '#productDetails_expanderTables_depthRightSections tr',
  ].join(', '))) {
    const label = row.querySelector('th, td, .a-text-bold');
    if (label?.closest('tr, li') !== row) continue;
    const value = label.nextElementSibling;
    if (!label?.textContent || !value?.textContent) continue;
    rows.push([clean(label.textContent).replace(/\s*:$/, '').toLowerCase(), clean(value.textContent)]);
  }
  for (const row of root.querySelectorAll('#productFactsDesktop_feature_div .a-fixed-left-grid-inner')) {
    const label = row.querySelector('.a-col-left');
    const value = row.querySelector('.a-col-right');
    if (label?.textContent && value?.textContent) {
      rows.push([clean(label.textContent).replace(/\s*:$/, '').toLowerCase(),clean(value.textContent)]);
    }
  }
  return rows;
}

// Only parse an unqualified, complete composition. A shell, lining or two conflicting
// blends cannot describe the whole item. No free-form material strings leave the tab.
function fabricRows(rows: Row[]): Row[] {
  const invalid: Row[] = [['cotton content','unknown'],['polyester content','unknown']];
  let composition: string | undefined;
  let results: Row[] = [];
  for (const [label,value] of rows) {
    if (!/^(?:fabric type|material|material composition|fabric composition)$/.test(label) || !value.includes('%')) continue;
    const parts = value.split(/\s*(?:,|\/|;|\band\b)\s*/i);
    const fibers = new Map<string,number>();
    let total = 0;
    for (const part of parts) {
      const found = part.match(/^(\d{1,3}(?:\.\d+)?)\s*%\s*(?:(?:organic|recycled) )?(cotton|polyester|nylon|spandex|elastane|wool|linen|viscose|rayon|silk|acrylic|modal|polyamide)$/i);
      if (!found) return invalid;
      const fiber = found[2].toLowerCase();
      const percent = Number(found[1]);
      if (!percent || fibers.has(fiber)) return invalid;
      total += percent;
      fibers.set(fiber,percent);
    }
    if (Math.abs(total - 100) > 0.0001) return invalid;
    const signature = JSON.stringify([...fibers].sort());
    if (composition && composition !== signature) return invalid;
    composition = signature;
    results = [...fibers].map(([fiber,percent])=>[fiber + ' content', percent + '%']);
  }
  return results;
}

// Normalize only explicit physical units. Unit Count may describe pieces, volume or weight.
function convert(key: MetricKey, n: number, unit: string, label: string): number | undefined {
  if (metrics[key].units.test(unit)) return n;
  if (key === 'volume') {
    if (/^(?:l|lit(?:er|re)s?)$/i.test(unit)) return n * 1000;
    if (/^(?:fl\.?\s*oz\.?|fluid ounces?)$/i.test(unit)) return n * 29.5735295625;
  }
  if (key === 'grams') {
    if (/^(?:kg|kilograms?)$/i.test(unit)) return n * 1000;
    if (/^(?:oz\.?|ounces?)$/i.test(unit)) return n * 28.349523125;
  }
  if (key === 'annual' && label.startsWith('annual ') && /^(?:kwh|kilowatt[- ]?hours?)$/i.test(unit)) return n;
  if (key === 'water' && label.endsWith('per cycle') && /^gal(?:lons?)?$/i.test(unit)) return n;
  if (key === 'settings' && label.endsWith('place settings') && !unit) return n;
}

function measure(rows: Row[], key: MetricKey, category: Category): number | undefined {
  const values = new Set<number>();
  for (const [label, text] of rows) {
    if (!metrics[key].field.test(label)) continue;
    if (key === 'pcr' && (category === 'trash-bag' ? /fib(?:er|re)/.test(label) : /plastic/.test(label))) return;
    const match = text.match(/^((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(.*)$/);
    if (!match) return;
    const n = convert(key, Number(match[1].replaceAll(',','')), match[2].trim(), label);
    if (n === undefined && ['unit count','battery capacity'].includes(label)) continue;
    if (n === undefined || !validMetric(key,n)) return;
    values.add(key === 'volume' || key === 'grams' ? Number(n.toFixed(2)) : n);
  }
  const [value] = values;
  return values.size === 1 && validMetric(key,value) ? value : undefined;
}

export function amazonCategory(root:Document) {
  const links = root.querySelectorAll('#wayfinding-breadcrumbs_feature_div a, #wayfinding-breadcrumbs_container a, #wayfinding-breadcrumbs_feature_div li .a-color-tier1');
  return clean(links[links.length-1]?.textContent ?? '');
}

export function discover(title: string, rows: Row[], asin: string, hover = false, breadcrumb = ''): Discovery | null {
  const data: Row[] = rows.map(([k,v]) => [clean(k).toLowerCase(), clean(v)]);
  const values = (label: RegExp) => data.filter(([k,v]) => label.test(k) && v).map(([,v]) => v);
  const type = values(/^(?:item type name|paper type)$/).join(' ');
  // A leaf can fill a gap, but cannot override a typed row or bypass accessory checks.
  const category = identify(clean(title),type) ??
    (!type && breadcrumb ? identify(clean(title),breadcrumb) : null);
  if (!category) return null;
  const issue = (message: string) => ({ category, issue: message });
  const ids = values(/^asin$/);
  if (hover || !ids.length || ids.some(id => id.toUpperCase() !== asin)) {
    return issue('Waiting for details for the selected ASIN.');
  }

  const brands = values(/^brand(?: name)?$/);
  const numbers = values(/^(?:item )?model number$/);
  const models = numbers.length ? numbers : values(/^model$/);
  // Some keyboard listings expose only Model Name in Amazon's technical details.
  if (category === 'keyboard' && !models.length) models.push(...values(/^model name$/));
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
  if (fields[category].includes('cotton')) data.push(...fabricRows(data));
  // Only an entire material field can serve as a second source for a PCR percentage.
  // Keep it alongside the labeled rows so disagreements suppress the estimate.
  if (fields[category].includes('pcr')) {
    for (const value of values(/^(?:material|material type|material composition)$/)) {
      const match = value.match(/^(\d+(?:\.\d+)?)\s*% post[- ]consumer (?:recycled )?(paper|fiber|fibre|plastic)$/i);
      if (match) {
        const kind = match[2].toLowerCase() === 'plastic' ? 'plastic' : 'fiber';
        data.push(['post-consumer ' + kind,match[1] + '%']);
      } else if (/post[- ]consumer/i.test(value)) data.push(['post-consumer content','unknown']);
    }
  }
  if (category === 'copy-paper') {
    const hints = parsePaperHints(title, new Map(data));
    if (hints?.category !== 'copy-paper') return issue('Check for white US Letter copy paper.');
    if (hints.specs) {
      const {weightLb, brightness, sheetCount} = hints.specs;
      Object.assign(specs, {weightLb, brightness, sheetCount});
    }
  }
  for (const key of fields[category]) {
    const n = measure(data, key, category);
    if (n !== undefined) specs[key] = n;
  }
  if ((specs.cotton ?? 0) + (specs.polyester ?? 0) > 100) {
    delete specs.cotton;
    delete specs.polyester;
  }
  // Some pages label the replacement wattage as actual power in another row.
  if (category === 'led-bulb' && specs.watts && data.some(([k,v]) =>
    /^(?:incandescent )?wattage equivalent$/.test(k) && Number.parseFloat(v) === specs.watts)) {
    delete specs.watts;
  }
  return { category, product: { asin, category, brand: brands[0] ?? '', model: models[0] ?? '',
    barcode: codes[0] ?? '', specs } };
}
