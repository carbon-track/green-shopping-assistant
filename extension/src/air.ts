import { matchAir, parseDetails, statusText, type Identity } from '../../review/matching';
import { gtin } from '../../review/model';
import type { AirSnapshot } from '../../review/air-model';

export type AirInput = { identity: Identity } | { issue: string };
export type AirDisplay = { issue: string; retry?: boolean } | {
  id: string; name: string; annual: string; area: string; ief: string; smoke: string; updated: string;
};

const airTitle = /\bair (?:purifiers?|cleaners?)\b/i;
const accessory = /\breplacement (?:air purifier )?filters?\b|\bfilters? (?:compatible with|for)\b|\b(?:bundle|multi[- ]?pack)\b|\b(?:pack of (?:[2-9]|\d{2,})|(?:[2-9]|\d{2,})[- ]?packs?)\b/i;
const accepted = /^(?:asin|brand(?: name)?|(?:item )?model number|upc|gtin|global trade identification number|number of (?:packs|items)|unit count|item package quantity|item type name)$/i;

export function airInput(title: string, rows: [string, string][], asin: string): AirInput | null {
  const type = rows.filter(([k]) => k.toLowerCase() === 'item type name').map(([,v]) => v).join(' ');
  if (!airTitle.test(title + ' ' + type)) return null;
  if (accessory.test(title + ' ' + type) || /\bfilter(s)?\b/i.test(type)) {
    return { issue: 'Check a single air cleaner without bundled accessories.' };
  }
  const ids = rows.filter(([k]) => k.toLowerCase() === 'asin');
  if (!ids.length || ids.some(([,v]) => v.trim().toUpperCase() !== asin)) {
    return { issue: 'Waiting for details for the selected ASIN.' };
  }
  const details = rows.filter(([k]) => accepted.test(k))
    .map(([k,v]) => k + ': ' + v.replace(/\s+/g, ' ')).join('\n');
  try {
    const identity = parseDetails(details, asin);
    if (!identity.brand || !identity.model || !identity.barcode) return { issue: statusText.partial };
    return { identity };
  } catch {
    return { issue: 'Check the model, barcode and pack size for the selected variant.' };
  }
}

export function readAir(root: Document, asin: string): AirInput | null {
  const title = root.querySelector('#productTitle')?.textContent ?? '';
  const rows: [string, string][] = [];
  const clean = (s: string) => s.replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/\s+/g,' ').trim();
  for (const row of root.querySelectorAll([
    '#productOverview_feature_div tr', '#productDetails_techSpec_section_1 tr', '#productDetails_techSpec_section_2 tr',
    '#productDetails_detailBullets_sections1 tr', '#detailBullets_feature_div li',
    '#prodDetails tr', '#productDetails_feature_div tr', '#productFactsDesktop_feature_div tr', '#productDetails_expanderTables_depthLeftSections tr',
    '#productDetails_expanderTables_depthRightSections tr',
  ].join(', '))) {
    const label = row.querySelector('th, td, .a-text-bold');
    const value = label?.nextElementSibling;
    if (!label?.textContent || !value?.textContent) continue;
    const name = clean(label.textContent).replace(/\s*:$/, '');
    if (accepted.test(name)) rows.push([name, clean(value.textContent)]);
  }
  const result = airInput(title, rows, asin);
  if (!result) return null;
  const hover = root.querySelector('[id*="twister" i] [data-asin]:hover');
  if (hover && hover.getAttribute('data-asin')?.toUpperCase() !== asin) {
    return { issue: 'Select a variant to check its identity.' };
  }
  return result;
}

export function validIdentity(value: unknown): value is Identity {
  if (!value || typeof value !== 'object') return false;
  const {brand, model, barcode} = value as Partial<Identity>;
  return [brand, model].every(x => typeof x === 'string' && x.trim() && x.length <= 120)
    && typeof barcode === 'string' && gtin(barcode) !== null;
}

export function airDisplay(identity: Identity, snapshot: AirSnapshot | null, now = Date.now()): AirDisplay {
  const age = snapshot ? now - Date.parse(snapshot.fetchedAt) : NaN;
  if (!snapshot || !Number.isFinite(age) || age < 0 || age >= 86400000) {
    return { issue: 'Refresh ENERGY STAR in the local review app.', retry: true };
  }
  const {status, candidates} = matchAir(identity, snapshot.models);
  if (status !== 'candidate') return { issue: statusText[status] };
  const m = candidates[0];
  return { id:m.pd_id, name:m.brand_name + ' ' + m.model_number,
    annual:m.annual_energy_use_kwh_yr, area:m.room_size_sq_ft, ief:m.integrated_energy_factor_cfm_w,
    smoke:m.smoke_free_clean_air_delivery, updated:snapshot.updatedAt.slice(0,10) };
}

export async function lookupAir(identity: Identity, request = fetch): Promise<AirDisplay> {
  try {
    const response = await request('http://127.0.0.1:8792/api/extension-air', {
      headers: { 'X-EcoPick-Air':'1' }, credentials:'omit', cache:'no-store', redirect:'error',
      referrerPolicy:'no-referrer', signal:AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error('Source unavailable');
    return airDisplay(identity, await response.json());
  } catch {
    return { issue:'Start the local EcoPick review service and try again.', retry:true };
  }
}
