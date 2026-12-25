import { gtin } from '../review/model';
import { bucketFor } from '../src/worker/candidates';
import { candidateKey, recentSnapshot, sectors, waterCategories, waterPages, type Lead } from '../src/shared/epa';
import { CANDIDATES_V1 } from '../src/worker/domain';

type WaterRow = {brand:string;model:string;codes:string;value:string;eligible:boolean};
type Water = Record<typeof waterCategories[number],WaterRow[]>;
type Safer = {program:string;category:string;sector:string;company_name:string;product_name:string;
  company_in_good_standing:boolean|null;product_url:string;upcs:number|null;gtins:number|null};

export function buildCandidates(water: Water, safer: Safer[]) {
  const index = new Map<string,Lead>();
  const seen = new Set<string>();
  for (const category of waterCategories) {
    for (const {brand,model,codes,value,eligible} of water[category]) {
      if (!brand || brand.length > 120 || !/^[a-z0-9][a-z0-9.-]{1,119}$/i.test(model) || /x/i.test(model)
          || /^(unknown|none|na|tbd|n\/a)$/i.test(brand) || /^(unknown|none|na|tbd)$/i.test(model)) continue;
      const key = candidateKey({category,brand,model,barcode:''})!;
      // Accessories and duplicate variants can disqualify an otherwise exact model.
      if (seen.has(key)) { index.delete(key); continue; }
      seen.add(key);
      if (!eligible || !/^(?:\d+|\d*\.\d+)$/.test(value) || Number(value) <= 0) continue;
      const identifiers = codes ? codes.split(',').map(s=>gtin(s.trim())) : [];
      if (identifiers.some(c=>!c)) continue;
      const n = Number(value);
      const extra = category === 'irrigation-controller' ? {zones:n,detail:n+' zones'}
        : category === 'ro-system' ? {detail:n+'% efficiency'} : {flow:n,detail:n+' gpm'};
      index.set(key,{kind:'watersense',name:brand+' '+model,...extra,
        ...(codes ? {codes:identifiers as string[]} : {}),url:'https://lookforwatersense.epa.gov/products/Product-Search-Results-'+waterPages[category]+'.html'});
    }
  }
  // Group across the entire source, including non-consumer and out-of-scope rows.
  // A shortened numeric UPC must never be padded back into the index.
  const byCode = new Map<string,{category:keyof typeof sectors;lead:Lead}|null>();
  for (const row of safer) {
    if (!row || typeof row.program !== 'string' || typeof row.sector !== 'string'
        || !Object.hasOwn(row,'upcs') || !Object.hasOwn(row,'gtins')) throw new Error('Malformed EPA row');
    const ok = row.program === 'Safer Choice' && row.category === 'Consumer Product'
      && row.company_in_good_standing === true && Object.hasOwn(sectors,row.sector)
      && row.company_name?.trim() && row.product_name?.trim()
      && /^https:\/\/www\.epa\.gov\/saferchoice\/products#search=[A-Za-z0-9]+$/.test(row.product_url);
    for (const raw of [row.upcs,row.gtins]) {
      if (!Number.isSafeInteger(raw) || !/^\d{12,14}$/.test(String(raw))) continue;
      const code = gtin(String(raw));
      if (!code) continue;
      const entry = ok ? {category:row.sector as keyof typeof sectors,lead:{
        kind:'safer-choice' as const,name:row.product_name.trim(),detail:row.company_name.trim(),url:row.product_url,
      }} : null;
      if (byCode.has(code) && JSON.stringify(byCode.get(code)) !== JSON.stringify(entry)) byCode.set(code,null);
      else byCode.set(code,entry);
    }
  }
  for (const [barcode,entry] of byCode) {
    if (entry) index.set(candidateKey({category:sectors[entry.category],brand:'',model:'',barcode})!,entry.lead);
  }
  return index;
}

export async function saveCandidates(db:D1Database,index:Map<string,Lead>,snapshot:string) {
  if (!recentSnapshot(snapshot) || !index.size) throw new Error('Empty or stale EPA snapshot');
  const buckets = Array.from({length:64},():Record<string,Lead>=>({}));
  for (const [key,lead] of index) buckets[bucketFor(key)][key] = lead;
  // Each refresh writes every shard, including empty ones, in a single transaction.
  const result = await db.batch(buckets.map((data,i)=>db.prepare(`
    INSERT INTO evidence_candidate_bucket(bucket,snapshot,version,payload) VALUES(?,?,?,?)
    ON CONFLICT(bucket) DO UPDATE SET snapshot=excluded.snapshot,version=excluded.version,payload=excluded.payload
    WHERE excluded.snapshot >= evidence_candidate_bucket.snapshot
  `).bind(i,snapshot,CANDIDATES_V1.version,JSON.stringify(data))));
  if (result.some(r=>!r.meta.changes)) throw new Error('Newer snapshot already stored');
}

export function publicIndex(index:Map<string,Lead>,snapshot:string) {
  const items:import('../src/shared/epa').PublicIndex['items'] = {};
  for (const [key,lead] of Array.from(index).sort(([a],[b])=>a<b?-1:a>b?1:0)) {
    if (lead.kind === 'watersense') items[key] = lead.codes ? [lead.detail,lead.codes.join(' ')] : [lead.detail];
    else items[key] = [lead.name,lead.url.split('#search=')[1]];
  }
  return {version:CANDIDATES_V1.version,snapshot,items};
}
