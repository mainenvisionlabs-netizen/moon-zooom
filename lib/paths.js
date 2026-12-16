import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export function projectPath(...parts) {
  return join(root, ...parts);
}

export function readProject(rel) {
  const candidates = [join(process.cwd(), rel), join(root, rel)];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return readFileSync(candidate, 'utf8');
  }
  return null;
}
