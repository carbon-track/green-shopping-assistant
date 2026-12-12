// Identity consistency check, independent of the number of Amazon pages we can access.
import assert from 'node:assert/strict';
import { airDisplay, airInput } from '../../extension/src/air';
import type { AirSnapshot } from '../../review/air-model';
import { matchAir } from '../../review/matching';

const response = await fetch('http://127.0.0.1:8792/api/extension-air', {
  headers: { 'X-EcoPick-Air': '1' }, redirect: 'error', signal: AbortSignal.timeout(5000),
});
assert.equal(response.status, 200);
const snapshot = await response.json() as AirSnapshot | null;
assert.ok(snapshot?.models.length, 'Sync the local ENERGY STAR snapshot first.');
const now = Date.now();
const age = now - Date.parse(snapshot.fetchedAt);
assert.ok(age >= 0 && age < 86400000, 'Refresh the local ENERGY STAR snapshot.');
const totals = { candidate: 0, conflict: 0, partial: 0, invalid: 0, missing: 0 };
const ids = new Set<string>();
let pairs = 0;

for (const record of snapshot.models) {
  for (const code of record.codes) {
    pairs++;
    const rows: [string,string][] = [
      ['ASIN','ZZCLEAN001'], ['Brand Name',record.brand_name], ['Model Number',record.model_number],
      ['GTIN',code], ['Number of Packs','1'],
    ];
    const input = airInput('Air Purifier', rows, 'ZZCLEAN001');
    assert.ok(input && 'identity' in input, record.pd_id);
    const { identity } = input;
    const { status } = matchAir(identity, snapshot.models);
    totals[status]++;
    const result = airDisplay(identity, snapshot, now);
    if ('id' in result) {
      assert.equal(result.id, record.pd_id);
      assert.ok(!record.conflicts.includes(code) && !record.model_number.includes('*'));
      ids.add(record.pd_id);
    }
    for (const field of ['brand', 'model'] as const) {
      const altered = { ...identity, [field]: identity[field] + '-TEST' };
      assert.ok('issue' in airDisplay(altered, snapshot, now), record.pd_id);
    }
    const stale = airInput('Air Purifier', rows, 'ZZCLEAN002');
    assert.ok(stale && 'issue' in stale, record.pd_id);
  }
}
assert.ok(pairs && ids.size);
console.log({ sha256: snapshot.sha256, usRecords: snapshot.models.length,
  withCodes: snapshot.models.filter(r => r.codes.length).length, pairs, ...totals, matchedIds: ids.size });
