// Load operator settings from .env (see .env.example). Values already set in the shell win, and empty values are skipped.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

let text = '';
try {
  text = readFileSync(fileURLToPath(import.meta.resolve('../.env')), 'utf8');
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}
for (const [name, value] of Object.entries(parseEnv(text))) {
  if (value && process.env[name] === undefined) process.env[name] = value;
}

// Keep the legacy script setting for existing operators. Remote keys are always target-specific.
export function localAdminKey(): string {
  const key = process.env.ECOPICK_LOCAL_ADMIN_API_KEY || process.env.ADMIN_API_KEY;
  if (!key) throw new Error('Set ADMIN_API_KEY in .env for the local Worker.');
  return key;
}
