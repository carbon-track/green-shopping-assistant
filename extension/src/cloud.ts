import type { Product } from '../../src/shared/products';
import { energyUrl, type EnergyMatch, type Receipt } from '../../src/shared/submissions';
import { gtin } from '../../review/model';

const base = __AIR_PREVIEW__ ? 'http://127.0.0.1:8791/api/v1/' : 'https://ecopick.carbontrackapp.com/api/v1/';

async function post(path: 'submissions' | 'matches', data: unknown) {
  const response = await fetch(base + path, {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data),
    credentials:'omit', redirect:'error', cache:'no-store', referrerPolicy:'no-referrer', signal:AbortSignal.timeout(8000),
  });
  if (!response.ok && response.status !== 409) throw new Error('Cloud unavailable');
  return response.json();
}

export async function lookup(p: Product): Promise<Receipt | null> {
  const {match} = await post('matches',{asin:p.asin});
  if (!match) return null;
  if (match.asin !== p.asin || match.category !== p.category
    || (p.brand && match.brand && p.brand.toLowerCase() !== match.brand.toLowerCase())
    || (p.model && match.model && p.model.toLowerCase() !== match.model.toLowerCase())
    || (p.barcode && match.barcode && gtin(p.barcode) !== gtin(match.barcode))) return {state:'conflict',energy:null};
  const sameVariant = p.brand && match.brand && ((p.model && match.model) || (p.barcode && match.barcode));
  return {state:'verified',energy:sameVariant ? match.energy : null,evidence:sameVariant ? match.evidence : undefined};
}

export async function upload({asin,category,brand,model,barcode,specs}: Product): Promise<Receipt> {
  const receipt = await post('submissions',{asin,category,brand,model,barcode,specs});
  if (!Object.hasOwn(messages,receipt.state)) throw new Error('Invalid response');
  return receipt;
}

const messages = {
  pending: 'Submitted · Pending review',
  verified: 'Identity verified',
  rejected: 'Not accepted by review',
  conflict: 'Conflicting details · No changes made',
};

export function displayReceipt(host: HTMLElement, receipt: Receipt) {
  host.replaceChildren(messages[receipt.state]);
  if (receipt.energy) host.append(energyDetails(receipt.energy));
}

export function energyDetails(energy: EnergyMatch) {
  const box = document.createElement('div');
  const link = document.createElement('a');
  link.href = energyUrl(energy);
  link.textContent = 'ENERGY STAR candidate ' + energy.id + ' ↗';
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  box.append(link,document.createElement('br'),[energy.metrics.join(' · '), 'Updated ' + energy.updated].filter(Boolean).join(' · '));
  return box;
}

export const disclosure = 'Send this ASIN, category, brand, model, barcode and specs to EcoPick for review? Approved identifiers can be reused by other shoppers.';
