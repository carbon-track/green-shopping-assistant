import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));
const preview = process.argv.includes('--preview');
const output = new URL(preview ? '../dist/extension-preview/' : '../dist/extension/', import.meta.url);
// Keep the art local to the shadow root without exposing extension URLs to the page.
const loader = { '.webp': 'dataurl', '.png': 'dataurl' };

await mkdir(output, { recursive: true });
await build({
  absWorkingDir: root,
  entryPoints: { side: 'extension/src/side.ts', records: 'extension/src/queue.ts', content: 'extension/src/content.ts', background: 'extension/src/background.ts' },
  outdir: fileURLToPath(output),
  bundle: true,
  loader,
  minifySyntax: true,
  define: { __AIR_PREVIEW__: JSON.stringify(preview) },
  format: 'iife',
  legalComments: 'none',
  target: 'chrome120',
});
await cp(new URL('./epa.json',import.meta.url),new URL('epa.json',output));
await cp(new URL('./side.html', import.meta.url), new URL('side.html', output));
await cp(new URL('./records.html', import.meta.url), new URL('records.html', output));
const manifest = new URL('./manifest.json', import.meta.url);
if (preview) {
  const config = JSON.parse(await readFile(manifest, 'utf8'));
  config.name = 'EcoPick · Local preview';
  config.host_permissions = ['http://127.0.0.1/*'];
  await writeFile(new URL('manifest.json', output), JSON.stringify(config, null, 2) + '\n');
} else {
  await cp(manifest, new URL('manifest.json', output));
}
await cp(new URL('./icons/', import.meta.url), new URL('icons/', output), { recursive: true });
await cp(new URL('../public/leaf.png',import.meta.url), new URL('icons/leaf.png',output));

if (preview) {
  // Standalone replay in the local review site. The extension package never includes the shim.
  const fixture = new URL('../dist/review/extension-check/', import.meta.url);
  await mkdir(fixture, { recursive: true });
  await build({
    absWorkingDir: root,
    entryPoints: ['tests/extension-check/replay.ts'],
    outfile: fileURLToPath(new URL('replay.js', fixture)),
    inject: [fileURLToPath(new URL('../tests/extension-check/runtime.ts', import.meta.url))],
    define: { __AIR_PREVIEW__: 'true', 'location.href': JSON.stringify('https://www.amazon.com/dp/ZZCLEAN001') },
    bundle: true,
    loader,
    target: 'chrome120',
  });
  await cp(new URL('../tests/extension-check/index.html', import.meta.url), new URL('index.html', fixture));
}
