import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const source = fileURLToPath(new URL('.', import.meta.url));
const output = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');
const caps: DossierCaps = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

try {
  mkdirSync(output, { recursive: true });
  cpSync(join(source, 'game'), join(output, 'game'), { recursive: true });

  const images = join(source, 'screenshots');
  const target = join(output, 'screenshots');
  mkdirSync(target, { recursive: true });
  if (existsSync(images)) cpSync(images, target, { recursive: true });

  const dossier = buildDossier(output, caps);
  const path = join(output, 'dossier.json');
  writeFileSync(path, dossier);
  console.log(`Wrote ${path} (${dossier.byteLength} bytes).`);
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`VEYL REACH hand-in: ${message}`);
  if (error instanceof DossierError && message.includes('screenshots/ holds no image')) {
    console.error('Add the captures listed in shots.json to screenshots/ before generating the dossier.');
  }
  process.exitCode = 1;
}
