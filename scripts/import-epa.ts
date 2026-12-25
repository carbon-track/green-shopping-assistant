// Local only. Work from two complete EPA downloads, never individual shopping queries.
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { getPlatformProxy } from 'wrangler';
import { buildCandidates, publicIndex, saveCandidates } from './epa-index';
import { waterCategories, recentSnapshot } from '../src/shared/epa';
import { CANDIDATES_V1 } from '../src/worker/domain';

const [archive,json,downloaded,persist] = process.argv.slice(2);
if (!persist || !/^\.wrangler\/[a-z0-9_-]+$/i.test(persist) || !recentSnapshot(downloaded)) {
  throw new Error('Expected WaterSense.zip SaferChoice.json YYYY-MM-DD .wrangler/local-name');
}
const water = JSON.parse(execFileSync('python3',[fileURLToPath(new URL('./watersense.py',import.meta.url)),archive],
  {encoding:'utf8',maxBuffer:32*1024*1024}));
const safer = JSON.parse(readFileSync(json,'utf8'));
if (!Array.isArray(safer) || safer.length < 4000 || !recentSnapshot(water.date)) throw new Error('Incomplete or stale EPA downloads');
const snapshot = [water.date,downloaded].sort()[0];
const index = buildCandidates(water.tables,safer);
const counts:Record<string,number> = {};
const entries = Array.from(index,([key,lead])=>{
  const [category,identifier] = JSON.parse(key);
  counts[category] = (counts[category] ?? 0)+1;
  return [category,lead.kind,lead.name,lead.detail,lead.codes?.join(' ') ?? (lead.kind==='safer-choice'?identifier:''),lead.url];
});
// Catch partial archives, API error payloads and schema changes before replacing an index.
if (waterCategories.some(k=>!counts[k]) || counts.showerhead < 1000 || counts['bath-faucet'] < 1000
    || !(counts['laundry-detergent'] >= 50)) throw new Error('Unexpected EPA coverage: '+JSON.stringify(counts));
const local = await getPlatformProxy<{DB:D1Database}>({persist:{path:persist+'/v3'},remoteBindings:false});
try {
  await saveCandidates(local.env.DB,index,snapshot);
  const totals = await local.env.DB.prepare('SELECT COUNT(*) AS entries FROM evidence_candidate_bucket AS b, json_each(b.payload)').first<{entries:number}>();
  if (totals?.entries !== index.size) throw new Error('D1 readback mismatch');
} finally { await local.dispose(); }
const stats = {snapshot,version:CANDIDATES_V1.version,waterDate:water.date,saferDownloaded:downloaded,
  waterRows:Object.fromEntries(waterCategories.map(k=>[k,water.tables[k].length])),saferRows:safer.length,counts,total:index.size};
mkdirSync('dist',{recursive:true});
writeFileSync('dist/epa-summary.json',JSON.stringify(stats,null,2)+'\n');
const template = readFileSync(new URL('./epa-catalog.html',import.meta.url),'utf8');
writeFileSync('dist/EcoPick-EPA.html',template.replace('/* DATA */',()=>JSON.stringify({stats,entries}).replaceAll('<','\\u003c')));
if (process.argv[6] === '--extension') {
  writeFileSync('extension/epa.json',JSON.stringify(publicIndex(index,snapshot),null,0)+'\n');
}
console.log(stats);
