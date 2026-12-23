// Writes dist/site/, the web page as a static folder: the viewer and what it loads, taken from
// dist/standalone/, and the page from web/. Run after the standalone build.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = fileURLToPath(new URL('.', import.meta.url));
const root = join(web, '..');
const standalone = join(root, 'dist/standalone');
const site = join(root, 'dist/site');

if (!existsSync(join(standalone, 'sectile.js'))) {
  console.error('dist/standalone/sectile.js is missing: run `npm run build`.');
  process.exit(1);
}
rmSync(site, { recursive: true, force: true });
mkdirSync(site, { recursive: true });
for (const name of ['sectile.js', 'pdf.worker.js', 'wasm', 'standard_fonts', 'iccs', 'cmaps', 'LICENSE-pdfjs.txt', 'LICENSE-sectile.txt']) {
  cpSync(join(standalone, name), join(site, name), { recursive: true });
}
for (const name of readdirSync(web)) {
  if (name !== 'build.mjs' && !name.endsWith('.d.ts')) cpSync(join(web, name), join(site, name));
}

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

function commit() {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return '';
  }
}

/** A link to the source, when package.json names an https address of it. */
function sourceLink() {
  const repository = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url;
  const url = String(repository ?? '').replace(/^git\+/, '').replace(/\.git$/, '');
  if (!/^https:\/\/[^\s"<>]+$/.test(url)) return '';
  return `<a href="${url.replace(/&/g, '&amp;')}" rel="noopener noreferrer">Source</a>`;
}

const built = commit();
const index = join(site, 'index.html');
writeFileSync(index, readFileSync(index, 'utf8')
  .replace('__VERSION__', () => `${pkg.version}${built ? ` (${built})` : ''}`)
  .replace('<!--source-->', sourceLink));
console.log(`dist/site: the web page, version ${pkg.version}`);
