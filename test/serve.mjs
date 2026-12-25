// Static file server for the smoke tests and for trying the viewer by hand.
// Serves dist/standalone, and fixture PDFs from test/fixtures/out as if they lay beside it.
// Supports HTTP range requests.
// Usage: node test/serve.mjs [port] [--no-range] [--only] [dir ...]
// With --only, just the given folders are served, under every path.
// The same files are also served under /sub/deck/, as a site serves a library under a path of
// its own (the smoke test of embedding).
// Else under /sectile/ only dist/site is served, the web page as GitHub Pages would serve it.
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const args = process.argv.slice(2);
const port = Number(args.find((a) => /^\d+$/.test(a)) ?? 4173);
const ranges = !args.includes('--no-range');
const extra = args.filter((a) => !/^\d+$/.test(a) && !a.startsWith('--')).map((a) => resolve(a));
const roots = args.includes('--only')
  ? extra
  : [resolve(here, '../dist/standalone'), resolve(here, 'fixtures/out'), resolve(here, 'smoke'), resolve(here, 'fixtures/static'), ...extra];

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.pdf': 'application/pdf', '.wasm': 'application/wasm', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8',
};

/** A prefix under which the same files are served too. */
const SUB_PATH = '/sub/deck/';

/** Where the web page is served, from its own folder alone; with --only nowhere (no path holds NUL). */
const SITE_PATH = args.includes('--only') ? '\0' : '/sectile/';
const site = resolve(here, '../dist/site');

const find = (path, folders) => {
  for (const root of folders) {
    const file = join(root, path);
    if (!file.startsWith(root)) continue;
    try {
      const stat = statSync(file);
      if (stat.isFile()) return { file, size: stat.size };
    } catch { /* next root */ }
  }
  return null;
};

createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  let path = normalize(decodeURIComponent(url.pathname));
  const onSite = path.startsWith(SITE_PATH);
  if (onSite) path = path.slice(SITE_PATH.length - 1);
  else if (path.startsWith(SUB_PATH)) path = path.slice(SUB_PATH.length - 1);
  if (path.endsWith('/')) path += 'index.html';
  const hit = find(path, onSite ? [site] : roots);
  if (!hit) {
    res.writeHead(404).end('not found');
    return;
  }
  const headers = {
    'Content-Type': TYPES[extname(hit.file)] ?? 'application/octet-stream',
    'Cache-Control': 'no-store',
  };
  if (ranges) headers['Accept-Ranges'] = 'bytes';
  const match = ranges ? /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '') : null;
  if (match && (match[1] !== '' || match[2] !== '')) {
    const start = match[1] === '' ? Math.max(0, hit.size - Number(match[2])) : Number(match[1]);
    const end = match[1] === '' || match[2] === '' ? hit.size - 1 : Math.min(hit.size - 1, Number(match[2]));
    if (start > end || start >= hit.size) {
      res.writeHead(416, { 'Content-Range': `bytes */${hit.size}` }).end();
      return;
    }
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${hit.size}`, 'Content-Length': end - start + 1 });
    if (req.method === 'HEAD') res.end();
    else createReadStream(hit.file, { start, end }).pipe(res);
    return;
  }
  res.writeHead(200, { ...headers, 'Content-Length': hit.size });
  if (req.method === 'HEAD') res.end();
  else createReadStream(hit.file).pipe(res);
}).listen(port, '127.0.0.1', function () {
  // With port 0 the system chooses one; the line names it.
  console.log(`sectile test server on http://127.0.0.1:${this.address().port}/`);
});
