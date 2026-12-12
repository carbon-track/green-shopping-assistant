import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { stop as stopExtensionCompiler } from 'esbuild';
import { build } from 'vite';

const { values } = parseArgs({
  options: { mode: { type: 'string' }, outDir: { type: 'string' }, extension: { type: 'boolean' } },
});

// Resolve the compiler Vite actually uses, even if pnpm installs two esbuild versions.
const { stop: stopWebCompiler } = createRequire(import.meta.resolve('vite'))('esbuild');

async function buildProject() {
  try {
    const preview = values.mode === 'review';
    const outDir = values.outDir ?? (preview ? 'dist/preview' : undefined);
    await build({ mode: values.mode, build: {
      ...(outDir ? { outDir } : {}),
      ...(preview ? { emptyOutDir: false } : {}),
    } });
    if (preview) {
      const path = join(outDir, '_headers');
      const headers = await readFile(path, 'utf8');
      await writeFile(path, headers.replace("default-src 'self';", "default-src 'self'; connect-src 'self' http://127.0.0.1:8792;"));
    }
    if (values.extension) await import('../extension/build.mjs');
  } finally {
    await stopWebCompiler();
    if (values.extension && stopExtensionCompiler !== stopWebCompiler) await stopExtensionCompiler();
  }
}

await buildProject().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

// Flush logs before exiting the completed one-shot build. Windows can retain a compiler pipe.
await Promise.all([process.stdout, process.stderr].map((stream) => new Promise((resolve) => stream.write('', resolve))));
process.exit(process.exitCode);
