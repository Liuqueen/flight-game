// Coastal Courier — the hand-in. The game is plain static files under game/
// (index.html and its ES modules, no network, no build step); the screenshots
// are real renders of that code in a browser. This program copies both into
// the output directory and writes dossier.json with make.fun's vendored
// library, exactly as the competition's gate rebuilds it.
//
// Run locally with: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// (outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output).
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps, as the kit states them: at most 4 screenshots of
// 256 KiB each, game/ at most 993 files and 48 MiB, the whole of /output at
// most 1000 entries and 64 MiB, and the dossier text capped at 160 KiB.
const DOSSIER_LIMITS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(source, target) {
  mkdirSync(target, { recursive: true });
  cpSync(source, target, { recursive: true });
}

function handIn() {
  // Start from an empty output directory so a stale file can never ride along.
  // Never remove the output directory itself: in the grader it is a
  // bind-mounted volume and removing its mount point fails (EBUSY), which
  // used to abort the whole hand-in. Empty only its contents, and create the
  // directory itself only when it does not already exist.
  if (!existsSync(outputDir)) mkdirSync(outputDir, { recursive: true });
  for (const child of readdirSync(outputDir)) {
    rmSync(join(outputDir, child), { recursive: true, force: true });
  }

  copyTree(join(repoRoot, 'game'), join(outputDir, 'game'));
  if (!existsSync(join(outputDir, 'game', 'index.html'))) {
    throw new Error('game/index.html is missing after the copy — refusing a broken hand-in');
  }

  // The screenshots are the entry's face: never ship a hand-in without them.
  const shots = join(repoRoot, 'screenshots');
  if (!existsSync(shots)) throw new Error('screenshots/ is missing — capture the renders first');
  copyTree(shots, join(outputDir, 'screenshots'));

  writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, DOSSIER_LIMITS));
}

handIn();
