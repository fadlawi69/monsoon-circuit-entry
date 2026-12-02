// Monsoon Circuit — the hand-in program.
//
// What it does, and nothing more: copy game/ and screenshots/ from this
// repository into the output directory, then write /output/dossier.json with
// buildDossier from vendor/makefun-game.ts. The grader runs it on Node 22
// with 1 CPU and a 10 second wall, so it stays small: no network, no heavy
// compute, no dependencies beyond the standard library.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  GAME_PATH_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

// The caps the competition's gate enforces, written out so the hand-in
// refuses locally instead of on the server.
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: GAME_PATH_MAX_BYTES,
};

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function handIn(): void {
  mkdirSync(out, { recursive: true });
  for (const dir of ['game', 'screenshots']) {
    const source = join(here, dir);
    if (!existsSync(source)) {
      throw new Error(`main.ts: ${dir}/ is missing from the repository`);
    }
    cpSync(source, join(out, dir), { recursive: true });
  }
  const dossier = buildDossier(out, CAPS);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`main.ts: wrote ${join(out, 'dossier.json')} (${dossier.length} bytes)`);
}

try {
  handIn();
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
  } else {
    console.error(`main.ts: failed: ${err instanceof Error ? err.message : String(err)}`);
  }
  process.exit(1);
}
