import type { Product } from '../shared/products';
import type { Report, ReportCandidate } from '../shared/reports';
import { publicSource } from '../shared/claims';
import { MANUFACTURER_REPORTS_V1, REPORT_REFERENCES_V1 as rule } from './domain';
import { bucketFor } from './candidates';
import { airPodsRepair } from '../shared/electronics';

// One public, product-independent request. Never fetch a URL from a listing, CSV or model.
const source = 'https://api.github.com/repos/Boavizta/environmental-footprint-data/contents/boavizta-data-us.csv?ref=main';
const day = 86400000;
export const hosts = new Map(Object.entries({
  Apple:['www.apple.com'], Google:['www.gstatic.com'], Samsung:['www.samsung.com'],
  Dell:['www.delltechnologies.com','i.dell.com','corporate.delltechnologies.com'],
  HP:['h20195.www2.hp.com'], Lenovo:['www.lenovo.com','static.lenovo.com'],
  Microsoft:['download.microsoft.com'], Asus:['csr.asus.com'], Fairphone:['www.fairphone.com'],
}));
const categories = new Map(Object.entries({
  Monitor:'monitor', Laptop:'laptop', Desktop:'desktop', Smartphone:'smartphone', Tablet:'tablet',
}));
const normalize = (s:string)=>s.trim().replace(/\s+/g,' ').toLowerCase();
const keyFor = (category:string,brand:string,model:string)=>JSON.stringify([category,normalize(brand),normalize(model)]);
type Index = Map<string,Report>;
type Sync = {entries:number;fetched:number|null;etag:string|null;next_attempt:number};

function* csvRows(text:string) {
  let row:string[]=[], field='', quoted=false;
  for (let i=0;i<text.length;i++) {
    const c=text[i];
    if (c==='"') {
      if (quoted && text[i+1]==='"') {field+='"';i++;}
      else quoted=!quoted;
    } else if (!quoted && (c===',' || c==='\n')) {
      row.push(field.trim());
      field='';
      if (c==='\n') {if (row.length>1) yield row;row=[];}
    } else field+=c;
  }
  if (quoted) throw new Error('Incomplete report data');
  if (row.length || field.trim()) yield [...row,field.trim()];
}

export function indexReports(text:string):Index {
  const rows=csvRows(text);
  const header=rows.next().value as string[]|undefined;
  const fields=['manufacturer','name','subcategory','gwp_total','report_date','sources'];
  if (!header || fields.some(f=>!header.includes(f))) throw new Error('Missing report fields');
  const offsets=fields.map(f=>header.indexOf(f));
  const index:Index=new Map();
  const seen=new Set<string>();
  for (const row of rows) {
    if (row.length!==header.length) throw new Error('Incomplete report row');
    const [brand,name,type,carbon,date,url]=offsets.map(i=>row[i]);
    const category=categories.get(type);
    if (!category || !hosts.has(brand) || !name || name.length>120 || /[<>\r\n]/.test(name)) continue;
    // Remove only a trailing category label. Keep suffixes, capacities and punctuation.
    const model=category==='monitor' ? name.replace(/ Monitor$/i,'') : name;
    const key=keyFor(category,brand,model);
    if (seen.has(key)) { index.delete(key); continue; }
    seen.add(key);
    if (!publicSource(url) || !hosts.get(brand)?.includes(new URL(url).host)
      || !/^[a-zA-Z0-9 ,./-]{4,40}$/.test(date) || !/\b(?:19|20)\d\d\b/.test(date)
      || !/^\d+(?:\.\d+)?$/.test(carbon) || !(Number(carbon)>0 && Number(carbon)<100000)) continue;
    index.set(key,{origin:'Boavizta',name,kg:Number(carbon),date,url});
  }
  return index;
}

async function readCsv(response:Response) {
  const max=2*1024*1024;
  if (!response.body || Number(response.headers.get('Content-Length'))>max) throw new Error('Bad report size');
  const reader=response.body.getReader();
  const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:false});
  let bytes=0, text='';
  for (;;) {
    const {done,value}=await reader.read();
    if (done) return text+decoder.decode();
    bytes+=value.byteLength;
    if (bytes>max) {await reader.cancel();throw new Error('Report size limit');}
    text+=decoder.decode(value,{stream:true});
  }
}

export async function syncReports(db:D1Database,request=fetch,now=Date.now()) {
  const prior=await db.prepare('SELECT * FROM report_sync WHERE id=1').first<Sync>();
  const cached={entries:prior?.entries??0,fetched:prior?.fetched??null,cached:true};
  if (prior && prior.next_attempt>now) return cached;
  // Scheduled and manual refreshes share one reservation. Back off for a day on failure.
  const lease=await db.prepare(`INSERT INTO report_sync(id,next_attempt) VALUES(1,?)
    ON CONFLICT(id) DO UPDATE SET next_attempt=excluded.next_attempt WHERE next_attempt<=?`)
    .bind(now+day,now).run();
  if (!lease.meta.changes) return cached;
  const res=await request(source,{redirect:'manual',signal:AbortSignal.timeout(15000),
    headers:{Accept:'application/vnd.github.raw+json','User-Agent':'EcoPick-report-index',
      ...(prior?.etag ? {'If-None-Match':prior.etag} : {})}});
  if (res.status===304 && prior?.entries) {
    await db.prepare('UPDATE report_sync SET next_attempt=?,fetched=? WHERE id=1').bind(now+rule.refreshDays*day,now).run();
    return {...cached,fetched:now};
  }
  if (res.status!==200) throw new Error('Report dataset unavailable');
  const index=indexReports(await readCsv(res));
  if (index.size<500 || index.size<(prior?.entries??0)*0.85) throw new Error('Incomplete report index');
  const buckets=Array.from({length:32},():Record<string,Report>=>({}));
  for (const [key,report] of index) buckets[bucketFor(key)%32][key]=report;
  await db.batch([
    ...buckets.map((bucket,i)=>db.prepare('INSERT OR REPLACE INTO report_bucket(bucket,payload) VALUES(?,?)')
      .bind(i,JSON.stringify(bucket))),
    db.prepare('UPDATE report_sync SET entries=?,fetched=?,next_attempt=?,etag=? WHERE id=1')
      .bind(index.size,now,now+rule.refreshDays*day,res.headers.get('ETag')),
  ]);
  return {entries:index.size,fetched:now,cached:false};
}

export async function findReport(db:D1Database,p:Product):Promise<ReportCandidate|undefined> {
  if (!p.model || !p.brand) return;
  let report:Report|undefined;
  const pods=MANUFACTURER_REPORTS_V1.airpods;
  if (p.category==='headphones' && normalize(p.brand)==='apple' && p.model.toUpperCase()===pods.model) {
    const repair=airPodsRepair();
    report={origin:'Apple',name:'AirPods Pro 3',date:pods.date,url:pods.url,kg:pods.carbon,
      recycled:pods.recycled,repair:{score:repair.repairScore!,url:repair.url}};
  } else {
    if (![...categories.values()].includes(p.category) || ![...hosts.keys()].some(b=>normalize(b)===normalize(p.brand))) return;
    const key=keyFor(p.category,p.brand,p.model);
    const row=await db.prepare(`SELECT payload FROM report_bucket,report_sync
      WHERE bucket=? AND id=1 AND fetched BETWEEN ? AND ?`)
      .bind(bucketFor(key)%32,Date.now()-rule.indexMaxAgeDays*day,Date.now()).first<{payload:string}>();
    if (row) report=JSON.parse(row.payload)[key];
  }
  if (!report) return;
  return reportCandidate(report,rule.version);
}

export async function reportCandidate(report:Report,version:string):Promise<ReportCandidate> {
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([version,report])));
  const id=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
  return {...report,id};
}
