// Button Kings entrypoint: assemble the dossier the make.fun scorer checks.
// Copies game/ and screenshots/ into MAKEFUN_OUTPUT_DIR (or OUTPUT_DIR),
// then writes dossier.json
// with the vendored kit library so the handed-in bytes match the scorer's.
//
// The caps below are the bounty's own gate values, read from the kit library
// header: passing them makes this program refuse exactly where the scorer
// would, instead of producing a dossier the gate then rejects.
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

const SCORER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
const MAX_DOSSIER_BYTES = 1536 * 1024; // 1.5 MiB hand-in ceiling

const outputDir = process.env.MAKEFUN_OUTPUT_DIR || process.env.OUTPUT_DIR || '/output';
mkdirSync(outputDir, { recursive: true });
// Start from a clean copy so a deleted game file cannot linger in the
// dossier from an earlier run into the same output directory.
// Sources resolve relative to this program, not the cwd: the scorer runs
// `node /bot/main.ts` from `/`, where bare 'game'/'screenshots' don't exist.
for (const part of ['game', 'screenshots']) {
  rmSync(join(outputDir, part), { recursive: true, force: true });
}
cpSync(new URL('./game', import.meta.url), join(outputDir, 'game'), { recursive: true });
cpSync(new URL('./screenshots', import.meta.url), join(outputDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(outputDir, SCORER_CAPS);
if (dossier.length === 0) {
  throw new Error('buildDossier produced an empty dossier');
}
if (dossier.length > MAX_DOSSIER_BYTES) {
  throw new Error(`dossier is ${dossier.length} bytes, over the 1.5 MiB ceiling`);
}
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(`dossier written to ${join(outputDir, 'dossier.json')} (${dossier.length} bytes)`);
