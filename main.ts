// Tumbang! Physics Sandbox — entry program (Node 22, standard library only).
//
// The game is this directory's game/ folder: plain static files a desktop
// browser loads offline (game/index.html and its classic scripts, no
// library and no network request). This program hands it in: it copies
// game/ and screenshots/ from beside this file to /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored
// make.fun library. Outside the grader's container, MAKEFUN_OUTPUT_DIR
// stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Written in plain JavaScript-compatible syntax (no type annotations) so
// `node --check` passes on it exactly as it does on the game's .js files.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DOSSIER_SCHEMA, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Clean-output handling: a stale dossier.json from an earlier run must
// never survive a failed build and masquerade as this run's output.
const dossierPath = join(out, 'dossier.json');
if (existsSync(dossierPath)) rmSync(dossierPath);

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes
// the bytes; the others refuse an entry the scorer would refuse (more than
// 4 screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB
// of game files, in all, or a path under game/ over 1000 bytes).
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(dossierPath, buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, err));
  process.exitCode = 1;
  process.exit(1);
}

// verifyOutput: re-read what was just written and check it is a real,
// in-cap dossier before reporting success. A run that cannot verify its
// own output is not a clean run.
verifyOutput(out, dossierPath);
console.log(`dossier.json written: ${statSync(dossierPath).size} bytes`);

function verifyOutput(dir, path) {
  const bytes = statSync(path).size;
  if (bytes > 1572864) {
    throw new Error(`verifyOutput: dossier.json is ${bytes} bytes (cap 1.5 MiB)`);
  }
  const parsed = JSON.parse(readFileSync(path, 'utf8'));
  if (parsed.schema !== DOSSIER_SCHEMA) {
    throw new Error(`verifyOutput: dossier schema is ${String(parsed.schema)} (expected ${DOSSIER_SCHEMA})`);
  }
  if (!Array.isArray(parsed.images) || parsed.images.length !== 4) {
    throw new Error(`verifyOutput: dossier.json holds ${Array.isArray(parsed.images) ? parsed.images.length : 'no'} images (expected 4)`);
  }
  if (typeof parsed.text !== 'string' || parsed.text.length < 1000) {
    throw new Error('verifyOutput: dossier.json has no usable text block');
  }
  if (parsed.cover !== 0) {
    throw new Error(`verifyOutput: dossier cover index is ${String(parsed.cover)} (expected 0)`);
  }
  if (!existsSync(join(dir, 'game', 'index.html'))) {
    throw new Error('verifyOutput: game/index.html is missing from the output');
  }
}

// ---- dossier refusals: a short report of every cap this entry breaks ----

/** Every refusal buildDossier would make of `dir`, one line each. It reads
 *  only directory listings and each screenshot's first 8 bytes. */
function dossierRefusals(dir) {
  const found = [];
  const n = (v) => v.toLocaleString('en-US');
  const gameDir = join(dir, 'game');
  if (!existsSync(gameDir)) {
    found.push('dossier: game/ is missing or not a directory');
    return found;
  }
  let entries = 0;
  let total = 0;
  const walk = (d, rel) => {
    for (const e of readDir(d)) {
      const p = rel === '' ? e : `${rel}/${e}`;
      entries++;
      if (Buffer.byteLength(p) > GAME_PATH_MAX_BYTES) {
        found.push(`dossier cap: game/${p} is a path of ${n(Buffer.byteLength(p))} bytes (max ${n(GAME_PATH_MAX_BYTES)})`);
      }
      const st = statSync(join(d, e));
      if (st.isDirectory()) walk(join(d, e), p);
      else if (st.isFile()) total += st.size;
      else found.push(`dossier: game/${p} is a symbolic link or special file`);
    }
  };
  walk(gameDir, '');
  if (entries > 993) found.push(`dossier cap: game/ has ${n(entries)} files and directories (max 993)`);
  if (total > 50331648) found.push(`dossier cap: game/'s files come to ${n(total)} bytes (max 50,331,648)`);
  const index = join(gameDir, 'index.html');
  if (!existsSync(index)) found.push('dossier: game/index.html is missing');
  else if (statSync(index).size > INDEX_HTML_MAX_BYTES) found.push(`dossier cap: game/index.html is ${n(statSync(index).size)} bytes (max ${n(INDEX_HTML_MAX_BYTES)})`);

  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) {
    found.push('dossier: screenshots/ is missing or not a directory');
  } else {
    const shots = readDir(shotsDir).filter((name) => !name.startsWith('.')).sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > Math.min(4, DOSSIER_MAX_IMAGES)) found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max 4)`);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      const bytes = statSync(path).size;
      if (bytes > 262144) found.push(`dossier cap: screenshots/${name} is ${n(bytes)} bytes (max 262,144)`);
      const head = readFileSync(path).subarray(0, 8);
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  }
  return found;
}

function readDir(d) {
  // An unreadable directory counts as empty here; buildDossier's own
  // error still reports what it refused.
  try {
    return readdirSync(d);
  } catch {
    return [];
  }
}

/** What main.ts prints on stderr when buildDossier refuses: every refusal found, then buildDossier's own words. */
function refusalReport(dir, err) {
  let found = [];
  try {
    found = dossierRefusals(dir);
  } catch {
    // A file that went away mid-walk: buildDossier's own words below still name what it refused.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
    `(library caps: dossier max ${DOSSIER_MAX_BYTES} bytes, ${DOSSIER_MAX_IMAGES} images)`,
  ].join('\n');
}
