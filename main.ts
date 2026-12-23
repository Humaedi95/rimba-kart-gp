// Hand-in program: copies game/ and screenshots/ to the output directory
// and writes dossier.json with the kit's buildDossier, byte for byte the
// way the gate rebuilds it. MAKEFUN_OUTPUT_DIR stands in for /output
// outside the grader. Runs on Node 22 standard library only.

import { cpSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const root = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
for (const dir of ['game', 'screenshots']) {
  const src = join(root, dir);
  if (!existsSync(src)) throw new Error(`missing ${dir}/ beside main.ts`);
  cpSync(src, join(out, dir), { recursive: true });
}

const dossier = buildDossier(root, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
});
writeFileSync(join(out, 'dossier.json'), dossier);
console.log(`wrote ${join(out, 'dossier.json')} (${dossier.length} bytes)`);
