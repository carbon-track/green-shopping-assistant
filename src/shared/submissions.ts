import type { Candidate, ReviewedClaim } from './claims';
import type { Product } from './products';

export const datasets = {
  'air-cleaner': 'gaa3-swy6', monitor: 'qbg3-d468', refrigerator: 'p5st-her9', washer: 'bghd-e2wd',
};
export type EnergyCategory = keyof typeof datasets;
export type EnergyMatch = {
  id: string;
  dataset: string;
  updated: string;
  metrics: string[];
  air?: { pm25: number; ief: number };
};
export function energyUrl(m: EnergyMatch) {
  return 'https://data.energystar.gov/resource/' + encodeURIComponent(m.dataset) + '.json?pd_id=' + encodeURIComponent(m.id);
}

export interface Submission {
  product: Product;
  candidate?: Candidate;
  research?: 'waiting'|'running'|'candidate'|'missing'|'failed'|'indexed';
  report?: import('./reports').ReportCandidate;
  reviewedReport?: import('./reports').ReviewedReport;
  ai?: import('./ai').AiResult;
  status: 'pending' | 'verified' | 'rejected';
  revision: number;
  updated: string;
  note: string;
  energy: EnergyMatch | null;
  evidence?: ReviewedClaim[];
}
export type Receipt = {
  reviewedReport?: import('./reports').ReviewedReport;
  state: 'pending' | 'verified' | 'conflict' | 'rejected';
  energy: EnergyMatch | null;
  evidence?: ReviewedClaim[];
};

export type ReviewStats = {
  pending:number; verified:number; rejected:number; categories:number;
  indexed:number; fetched:number|null; published:number;
  waiting:number; candidates:number; failed:number; missing:number;
};
export type AiUsage = {
  day:string; daily:number; calls:number; automatic:number;
  globalLimit:number; researchLimit:number; research:number;
};
