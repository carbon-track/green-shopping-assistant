import { cp, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));
const output = new URL('../dist/extension/', import.meta.url);

await mkdir(output, { recursive: true });
await build({
  absWorkingDir: root,
  entryPoints: { content: 'extension/src/content.ts', background: 'extension/src/background.ts' },
  outdir: fileURLToPath(output),
  bundle: true,
  format: 'iife',
  legalComments: 'none',
  target: 'chrome120',
});
await Promise.all([
  cp(new URL('./manifest.json', import.meta.url), new URL('manifest.json', output)),
  cp(new URL('./icons/', import.meta.url), new URL('icons/', output), { recursive: true }),
]);
