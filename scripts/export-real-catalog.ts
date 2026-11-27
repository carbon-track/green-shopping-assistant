import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { parseCatalogImport } from '../src/worker/validation';
import { ratedProducts, realCatalog } from './real-catalog';

const { values } = parseArgs({
  options: {
    approved: { type: 'boolean', default: false },
    'expected-generation': { type: 'string' },
    reviewer: { type: 'string' },
    out: { type: 'string', default: 'dist/catalog/real-catalog.json' },
  },
});

const catalog = realCatalog({
  approved: values.approved,
  expectedGeneration: values['expected-generation'] ?? null,
  reviewer: values.reviewer,
});
// Fail before writing if the importer would reject the batch.
parseCatalogImport(catalog, Date.now());

const out = resolve(values.out);
await mkdir(dirname(out), { recursive: true });
await writeFile(out, `${JSON.stringify(catalog, null, 2)}\n`);

console.log(`Wrote ${catalog.listings.length} listings (${catalog.source}, rule ${catalog.profile.version}) to ${out}`);
if (catalog.source !== 'approved') {
  console.log('Draft batch: staging or local only. Add --approved for the production batch under rule 1.0.0.');
}
for (const product of ratedProducts()) {
  console.log(`- ${product.asin} ${product.title}: ${product.note}`);
}
