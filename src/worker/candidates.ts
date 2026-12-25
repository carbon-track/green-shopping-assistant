import type { Candidate } from '../shared/claims';
import type { Product } from '../shared/products';
import { CANDIDATES_V1 } from './domain';
import { candidateKey, matchLead, recentSnapshot, type Lead } from '../shared/epa';

// Spread lookups across bounded D1 rows. A bucket never substitutes for the full key.
export function bucketFor(key:string) {
  let n = 0;
  for (let i=0;i<key.length;i++) n = (n*31 + key.charCodeAt(i)) % 64;
  return n;
}

export async function findCandidate(db:D1Database,p:Product):Promise<Candidate|undefined> {
  const key = candidateKey(p);
  if (!key) return;
  const row = await db.prepare('SELECT snapshot,payload FROM evidence_candidate_bucket WHERE bucket=? AND version=?')
    .bind(bucketFor(key),CANDIDATES_V1.version).first<{snapshot:string;payload:string}>();
  if (!row || !recentSnapshot(row.snapshot)) return;
  const lead:Lead|undefined = JSON.parse(row.payload)[key];
  return matchLead(lead,p,row.snapshot);
}
