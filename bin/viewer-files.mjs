// The files of the built viewer (dist/standalone), listed once: `pack`, `embed` and the web
// page (web/build.mjs) take from here what they copy.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** What the element needs, found beside sectile.js, and the licences of it all. */
export const VIEWER_FILES = ['sectile.js', 'pdf.worker.js', 'wasm', 'standard_fonts', 'iccs', 'cmaps', 'LICENSES.txt'];
/** The extensions a page may import beside sectile.js (docs/marks.md, docs/watch.md). */
export const EXTENSION_FILES = ['marks.js', 'edit.js', 'watch.js'];
/** The page of its own that a packed deck has. */
export const PAGE_FILES = ['index.html', 'page.js'];

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const standalone = join(root, 'dist/standalone');

export const sha256 = (data) => createHash('sha256').update(data).digest('hex');

/** The files of the built viewer under these names, folders with all they hold, sorted. */
export function viewerEntries(names, fail) {
  const missing = names.filter((name) => !existsSync(join(standalone, name)));
  if (missing.length > 0) {
    fail(`the viewer is not built: ${join(standalone, missing[0])} is missing. Run "npm run build" first.`);
  }
  // By code units, as the pack has always sorted them: the order is part of the viewer's hash.
  const sorted = (list) => list.toSorted((a, b) => (a < b ? -1 : Number(a > b)));
  const below = (name) => statSync(join(standalone, name)).isDirectory()
    ? sorted(readdirSync(join(standalone, name))).flatMap((child) => below(`${name}/${child}`))
    : [name];
  return sorted(names).flatMap(below).map((name) => ({ name, data: readFileSync(join(standalone, name)) }));
}

/** A hash of the viewer's files: what changes when sectile changes. */
export const viewerHash = (entries) => sha256(entries.map((entry) => `${entry.name}\0${sha256(entry.data)}\n`).join(''));

/** The version of this sectile: package version and, in a git checkout, the commit (dirty when changed). */
export function sectileVersion() {
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  try {
    const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const commit = git('rev-parse', '--short', 'HEAD').trim();
    const dirty = git('status', '--porcelain', '--untracked-files=no', '--', 'src', 'standalone', 'bin').trim() !== '';
    return `${version}+${commit}${dirty ? '.dirty' : ''}`;
  } catch {
    return version;
  }
}
