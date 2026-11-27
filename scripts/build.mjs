import { createRequire } from 'node:module';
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
    await build({ mode: values.mode, ...(values.outDir ? { build: { outDir: values.outDir } } : {}) });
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
