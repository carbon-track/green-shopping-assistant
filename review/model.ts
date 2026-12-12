export const decisions = { pending: 'Pending', verified: 'Verified', rejected: 'Rejected' } as const;
export type Decision = keyof typeof decisions;
export interface Draft {
  asin: string;
  name: string;
  brand: string;
  mpn: string;
  barcode: string;
  sheets: string;
  source: string;
  decision: Decision;
  reviewer: string;
  note: string;
  pcr: string;
  packaging: 'unknown' | 'plastic' | 'plastic-free';
  fiberUrl: string;
  packagingUrl: string;
  web: boolean;
  extension: boolean;
  permission: string;
}
export interface Revision {
  draft: Draft;
  version: number;
  savedAt: string | null;
}
export interface Product extends Revision {
  research: { note: string; matches: string[]; evidence: {title: string; url: string; excerpt: string}[]; checkedAt: string } | null;
}
export function blank(): Draft {
  return { asin: '', name: '', brand: '', mpn: '', barcode: '', sheets: '', source: '',
    decision: 'pending', reviewer: '', note: '', pcr: '', packaging: 'unknown', fiberUrl: '', packagingUrl: '',
    web: false, extension: false, permission: '' };
}

export function gtin(raw: string): string | null {
  if (!/^(?:\d{8}|\d{12,14})$/.test(raw) || /^0+$/.test(raw)) return null;
  const key = raw.padStart(14, '0');
  const sum = [...key].reduce((total, digit, i) => total + Number(digit) * (i % 2 ? 1 : 3), 0);
  return sum % 10 === 0 ? key : null;
}

export function validate(d: Draft): string | null {
  if (!/^[A-Z0-9]{10}$/.test(d.asin)) return 'Enter a 10-character Amazon US ASIN.';
  if (!d.name || !d.reviewer) return 'Product name and reviewer are required.';
  if (!Object.hasOwn(decisions, d.decision) || !['unknown', 'plastic', 'plastic-free'].includes(d.packaging)) return 'Invalid review status.';
  if (d.barcode && !gtin(d.barcode)) return 'Check the barcode length and check digit.';
  if (d.sheets && !/^[1-9]\d{0,5}$/.test(d.sheets)) return 'Enter the total sheet count as a positive whole number.';
  if (d.pcr && (!/^\d{1,3}(\.\d{1,2})?$/.test(d.pcr) || Number(d.pcr) > 100)) return 'Recycled fiber must be between 0 and 100%.';
  if (d.pcr && !d.fiberUrl) return 'Add a source for the recycled fiber value under Evidence.';
  if (d.packaging !== 'unknown' && !d.packagingUrl) return 'Add a packaging source under Evidence.';
  for (const value of [d.source, d.fiberUrl, d.packagingUrl, d.permission]) {
    if (!value) continue;
    try {
      const url = new URL(value);
      if (url.protocol === 'https:' && !url.username && !url.password) continue;
    } catch { /* Report the same error for malformed and non-HTTPS links. */ }
    return 'Sources and permissions must be HTTPS links without credentials.';
  }
  if (d.decision === 'verified' && (!d.brand || !(d.mpn || d.barcode) || !d.sheets || !d.source)) {
    return 'Verification requires a brand, model or barcode, sheet count and identity source.';
  }
  if (d.decision === 'rejected' && !d.note) return 'Explain the mismatch in the review note.';
  if ((d.web || d.extension) && (d.decision !== 'verified' || !d.permission)) {
    return 'Channel permissions require verified identity and a permission source.';
  }
  return null;
}
