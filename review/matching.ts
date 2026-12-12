import { normalizeAsin } from '../src/shared/amazon';
import { gtin } from './model';
import type { AirModel } from './air-model';

export interface Identity {
  brand: string;
  model: string;
  barcode: string;
}
export interface Listing extends Identity {
  asin: string;
  checked_at: string;
  version: number;
  source?: string;
}

const key = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
export function matchAir(input: Identity, models: AirModel[]) {
  const brand = key(input.brand);
  const model = key(input.model);
  const code = gtin(input.barcode);
  const byCode = code ? models.filter(m => m.codes.includes(code)) : [];
  // Punctuation and suffixes can identify different variants. Never expand wildcards.
  const byModel = model ? models.filter(m => key(m.model_number) === model &&
    (!brand || key(m.brand_name) === brand)) : [];
  const candidates = [...new Set([...byCode, ...byModel])];
  const result = (status: 'invalid' | 'conflict' | 'missing' | 'partial' | 'candidate') => ({ status, candidates });
  if (input.barcode && !code) return result('invalid');
  if (!candidates.length) return result('missing');
  if (byCode.length > 1 || byModel.length > 1 || candidates.length > 1) return result('conflict');
  const m = candidates[0];
  if ((code && m.conflicts.includes(code)) || (brand && key(m.brand_name) !== brand)
    || (model && key(m.model_number) !== model && !m.model_number.includes('*'))
    || (code && !byCode.length && m.codes.length)) return result('conflict');
  if (!brand || !model || !byCode.length || !byModel.length || model.includes('*')) return result('partial');
  return result('candidate');
}

export const statusText = {
  invalid: 'Check the barcode length and check digit.',
  missing: 'No matching US record. Check the model suffix and barcode.',
  conflict: 'Conflicting identifiers or multiple records. Check the exact variant.',
  partial: 'Partial match. Check the brand, exact model and barcode.',
  candidate: 'Brand, model and barcode agree. Pending review.',
};

export function parseDetails(text: string, asin: string): Identity {
  const fields = { asin: '', brand: '', model: '', barcode: '' };
  const lines = text.replace(/[\u200e\u200f\u202a-\u202e]/g, '').split(/\r?\n/);
  for (const line of lines) {
    const pack = line.trim().match(/^(?:Number of (?:Packs|Items)|Unit Count|Item Package Quantity)(?:\s*[:|]\s*|\s+)(.+)$/i);
    if (pack && !/^1(?:\.0+)?(?:\s+Count)?$/i.test(pack[1].trim())) {
      throw new Error('Check the pack size. Only single units can be compared.');
    }
    const parts = line.trim().match(/^(ASIN|Brand(?: Name)?|(?:Item )?Model Number|UPC|GTIN|Global Trade Identification Number)(?:\s*[:|]\s*|\s+)(.+)$/i);
    if (!parts) continue;
    const label = key(parts[1]);
    const field = label === 'asin' ? 'asin' : label.startsWith('brand') ? 'brand'
      : label.includes('model') ? 'model' : 'barcode';
    const value = parts[2].trim();
    if (field === 'barcode' && !gtin(value)) throw new Error('Enter a single valid UPC or GTIN.');
    if (fields[field] && key(fields[field]) !== key(value)) {
      if (field === 'barcode' && gtin(value) === gtin(fields.barcode)) continue;
      throw new Error('Multiple values found. Copy details for one variant only.');
    }
    fields[field] = value;
  }
  if (normalizeAsin(fields.asin) !== asin) throw new Error('Include the matching ASIN in the item details.');
  const { brand, model, barcode } = fields;
  if (!barcode && !model) throw new Error('Include a Model Number or UPC row.');
  return { brand, model, barcode };
}
