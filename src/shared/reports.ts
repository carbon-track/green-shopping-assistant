export const reportDataset = 'https://github.com/Boavizta/environmental-footprint-data';
export const reportLicense = 'https://opendatacommons.org/licenses/odbl/1-0/';
export type Report = {
  name:string; date:string; url:string; kg?:number;
  origin:'Boavizta'|'Apple'|'Manufacturer';
  recycled?:number;
  repair?:{score:number;url:string};
};
export type ReportCandidate = Report & {id:string};
export type ReviewedReport = Report & {checkedAt:string};

export function reportSummary(r:Report) {
  return [r.kg!==undefined && r.kg+' kg CO₂e',r.recycled!==undefined && r.recycled+'% recycled materials',
    r.repair && 'Repairability '+r.repair.score+'/10'].filter(Boolean).join(' · ');
}
