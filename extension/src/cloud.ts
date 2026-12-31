import type { AnalysisInput } from '../../src/shared/ai';
import { energyUrl, type EnergyMatch, type Receipt } from '../../src/shared/submissions';
import { publicSource } from '../../src/shared/claims';
import { reportSummary, reportDataset, reportLicense } from '../../src/shared/reports';
import { gtin } from '../../review/model';

export const base = __AIR_PREVIEW__ ? 'http://127.0.0.1:8791/api/v1/' : 'https://ecopick.carbontrackapp.com/api/v1/';

async function post(path: 'submissions' | 'matches', data: unknown) {
  const response = await fetch(base + path, {
    method:'POST', headers:{'Content-Type':'application/json',...(path==='submissions' ? {'X-EcoPick-Research':'1'} : {})}, body:JSON.stringify(data),
    credentials:'omit', redirect:'error', cache:'no-store', referrerPolicy:'no-referrer', signal:AbortSignal.timeout(8000),
  });
  if (!response.ok && response.status !== 409) throw new Error('Cloud unavailable');
  return response.json();
}

export async function lookup(p: AnalysisInput): Promise<Receipt | null> {
  const {match} = await post('matches',{asin:p.asin});
  if (!match) return null;
  if (p.category==='unknown') return {state:'conflict',energy:null};
  if (match.asin !== p.asin || match.category !== p.category
    || (p.brand && match.brand && p.brand.toLowerCase() !== match.brand.toLowerCase())
    || (p.model && match.model && p.model.toLowerCase() !== match.model.toLowerCase())
    || (p.barcode && match.barcode && gtin(p.barcode) !== gtin(match.barcode))) return {state:'conflict',energy:null};
  const sameVariant = p.brand && match.brand && ((p.model && match.model) || (p.barcode && match.barcode));
  return {state:'verified',reviewedReport:sameVariant ? match.reviewedReport : undefined,energy:sameVariant ? match.energy : null,evidence:sameVariant ? match.evidence : undefined};
}

export async function upload(product: AnalysisInput): Promise<Receipt> {
  // Saved records also have local timestamps and state. Never include them in uploads.
  const {asin,category}=product;
  const body = product.category==='unknown'
    ? {asin,category,title:product.title,breadcrumb:product.breadcrumb}
    : {asin,category,brand:product.brand,model:product.model,barcode:product.barcode,specs:product.specs};
  const receipt = await post('submissions',body);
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
  const report = receipt.reviewedReport;
  if (report && publicSource(report.url)) {
    const box = document.createElement('div');
    const link = (url:string,title:string)=>{
      const a=document.createElement('a');
      a.href=url;
      a.textContent=title;
      a.target='_blank';
      a.rel='noopener noreferrer';
      return a;
    };
    box.append(link(report.url,report.name+' ↗'),' · '+report.date,document.createElement('br'),reportSummary(report));
    if (report.repair && report.repair.url!==report.url && publicSource(report.repair.url)) box.append(' · ',link(report.repair.url,report.origin==='Manufacturer'?'Manufacturer ↗':'iFixit ↗'));
    if (report.origin==='Boavizta') box.append(document.createElement('br'),link(reportDataset,'Boavizta'),' · ',link(reportLicense,'ODbL 1.0'));
    box.append(document.createElement('br'),'Reviewed '+report.checkedAt.slice(0,10));
    host.append(box);
  }
}

export function energyDetails(energy: EnergyMatch) {
  const box = document.createElement('div');
  const link = document.createElement('a');
  link.href = energyUrl(energy);
  link.textContent = 'ENERGY STAR candidate ' + energy.id;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  box.append(link,document.createElement('br'),[energy.metrics.join(' · '), 'Updated ' + energy.updated].filter(Boolean).join(' · '));
  return box;
}

export const disclosure = 'Send this ASIN, category, brand, model, barcode and specs to EcoPick for review? EcoPick may search manufacturer reports via Pinaic using category, brand and model. Approved identifiers can be reused by other shoppers.';
