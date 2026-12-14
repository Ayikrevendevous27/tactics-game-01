// Emberfall Tactics — make.fun hand-in program.
// Copies game/ and screenshots/ from this repository into the output
// directory and writes dossier.json with the kit's buildDossier, so the
// gate can rebuild the same dossier byte for byte and compare.

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoDir = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// The caps this bounty is judged under: 160 KiB of source text in the
// dossier, at most 4 screenshots of at most 256 KiB each.
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
};

function copyTree(name: string): void {
  cpSync(join(repoDir, name), join(outputDir, name), {
    recursive: true,
    dereference: false,
  });
}

mkdirSync(outputDir, { recursive: true });
copyTree('game');
copyTree('screenshots');

const dossier = buildDossier(repoDir, CAPS);
writeFileSync(join(outputDir, 'dossier.json'), dossier);

console.log(
  'Emberfall Tactics handed in: game/ + screenshots/ copied to ' +
    outputDir +
    ', dossier.json written (' +
    dossier.byteLength +
    ' bytes).',
);
