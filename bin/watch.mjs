// `sectile watch`: a local server that shows the PDFs of a build folder in the viewer, tells
// open pages when a PDF was rebuilt, and keeps a few earlier states of each to compare with.
// A working view, not a history: the states live in a temporary folder and go when the
// server stops.
import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { copyFile, mkdir, open, readFile, readdir, rename, rm, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const WATCH_USAGE = `Usage: sectile watch <folder-or-pdf> [--port N] [--base <folder>] [--keep N] [--done <file>] [--spotlight <program>] [--kinds <list>] [--title <name>] [--open]

Serves the viewer for the PDFs of a folder on http://127.0.0.1:<port>/ and updates open
pages when a PDF is rebuilt. Slides that changed are flagged against an earlier state:
the previous build (default), the start of the session, or a state you pinned.

  --port N         port to listen on (default 4178)
  --base <folder>  also compare with the PDFs of the same name in this folder
  --keep N         builds kept per PDF besides the start and a pinned one (default 8)
  --done <file>    a file the build writes last, with {name} for the PDF's name without
                   ".pdf". A PDF newer than it is still being built and is not taken up.
                   For latexmk, which writes the PDF once per pass:
                     --done '<auxdir>/{name}.fdb_latexmk'
                   Without the option, <name>.fdb_latexmk beside the PDF is used if there.
  --spotlight <program>
                   a program that finds where two pages differ. Before and After of a
                   changed slide then dim everything else. It is called as
                     <program> regions <before.pdf> <page> <page> <after.pdf> <page> <page>
                   (pages from 1) and prints JSON: per side "before" and "after" the "notes"
                   and one entry in "pages" with "boxes" and "moved" (left, top, right,
                   bottom in points from the top left), "mostly" and "extra".
                   A ".py" file is run with python3 -I, a ".js" or ".mjs" file with node.
  --kinds <list>   order of the kinds on a shelf, comma-separated (default
                   presentation,handout,slides,notes,sheets,exercises,solutions)
  --title <name>   name of the list (default: the git repository that holds the folder,
                   else the folder's name)
  --open           open the page in the browser

The list of a folder puts its PDFs on shelves, one per prefix of their names that they
share: crs-handout.pdf and crs-sheets.pdf go on the shelf "crs" as handout and sheets.
A shelf is named by the Keywords of its PDFs, or else by the prefix.

The earlier states are copies in a temporary folder. They are deleted when the server
stops. Nothing is written into the watched folder or the base folder.`;

/** Everything of the server's own lives under this path prefix. */
const API = '/__sectile/';
const POLL_MS = 200;

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.pdf': 'application/pdf', '.wasm': 'application/wasm', '.css': 'text/css', '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
};

/** Sends a file, whole or the range asked for. */
function sendFile(req, res, file, size) {
  const headers = {
    'Content-Type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'Cache-Control': 'no-store',
    'Accept-Ranges': 'bytes',
  };
  const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  if (match && (match[1] !== '' || match[2] !== '')) {
    const start = match[1] === '' ? Math.max(0, size - Number(match[2])) : Number(match[1]);
    const end = match[1] === '' || match[2] === '' ? size - 1 : Math.min(size - 1, Number(match[2]));
    if (start > end || start >= size) {
      res.writeHead(416, { 'Content-Range': `bytes */${size}` }).end();
      return;
    }
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
    if (req.method === 'HEAD') res.end();
    else createReadStream(file, { start, end }).on('error', () => res.destroy()).pipe(res);
    return;
  }
  res.writeHead(200, { ...headers, 'Content-Length': size });
  if (req.method === 'HEAD') res.end();
  else createReadStream(file).on('error', () => res.destroy()).pipe(res);
}

/** Size of a regular file, or null. */
function fileSize(file) {
  try {
    const info = statSync(file);
    return info.isFile() ? info.size : null;
  } catch {
    return null;
  }
}

/**
 * Name of the git repository that holds a folder: the first folder upwards with a `.git`
 * entry, a folder or, in a worktree, a file. Null outside a repository.
 */
export function repositoryName(folder) {
  for (let dir = resolve(folder); ; dir = dirname(dir)) {
    if (existsSync(join(dir, '.git'))) return basename(dir);
    if (dirname(dir) === dir) return null;
  }
}

/** A path as one writes it: inside the home folder from `~`. */
export function homePath(path, home = homedir()) {
  if (!home || home === sep) return path;
  if (path === home) return '~';
  return path.startsWith(home + sep) ? `~${sep}${path.slice(home.length + 1)}` : path;
}

/** The file below `root` that a URL path names, or null when the path leaves the root. */
export function safeJoin(root, path) {
  const file = resolve(root, `.${sep}${path}`);
  return file === root || file.startsWith(root + sep) ? file : null;
}

async function hashOf(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

/** PDF.js for Node, loaded the first time a PDF's fields are read. */
let pdfjs = null;

/**
 * Title, Subject, Keywords and page count of a PDF, or null when it cannot be read. Reads the
 * whole file: the copies in the store are whole by construction.
 */
async function readFields(file) {
  pdfjs ??= import('pdfjs-dist/legacy/build/pdf.mjs');
  const { getDocument } = await pdfjs;
  let task = null;
  try {
    task = getDocument({ data: new Uint8Array(await readFile(file)), verbosity: 0, isEvalSupported: false, useSystemFonts: false });
    const doc = await task.promise;
    const { info } = await doc.getMetadata();
    const text = (value) => (typeof value === 'string' && value.trim() ? value.trim() : null);
    return { pages: doc.numPages, title: text(info?.Title), subject: text(info?.Subject), keywords: text(info?.Keywords) };
  } catch {
    return null;
  } finally {
    await task?.destroy().catch(() => {});
  }
}

async function edges(file, size) {
  const handle = await open(file, 'r');
  try {
    const head = Buffer.alloc(Math.min(8, size));
    const tail = Buffer.alloc(Math.min(1024, size));
    await handle.read(head, 0, head.length, 0);
    await handle.read(tail, 0, tail.length, size - tail.length);
    return { head, tail };
  } finally {
    await handle.close();
  }
}

/**
 * Starts the server. Resolves when it listens; the returned object stops it.
 * @param {{ target: string, port?: number, base?: string | null, keep?: number, kinds?: string | null, title?: string | null, log?: (line: string) => void }} options
 */
export async function startWatch(options) {
  const { SnapshotRing, isPlainPdfName, looksComplete, settle, DEFAULT_KEEP, DEFAULT_KINDS, parseKinds, shelve } = await import('../dist/lib/core.js');
  const log = options.log ?? console.log;
  const target = resolve(options.target);
  const single = statSync(target).isFile() ? basename(target) : null;
  const folder = single ? dirname(target) : target;
  if (single && !isPlainPdfName(single)) throw new Error(`${single} is not a PDF file the viewer can open`);
  const baseFolder = options.base ? resolve(options.base) : null;
  if (baseFolder && !statSync(baseFolder).isDirectory()) throw new Error(`${baseFolder} is not a folder`);
  const keep = options.keep ?? DEFAULT_KEEP;
  const kinds = options.kinds ? parseKinds(options.kinds) : DEFAULT_KINDS;
  const name = options.title?.trim() || repositoryName(folder) || basename(folder);
  if (kinds.length === 0) throw new Error('--kinds needs at least one kind');
  // The file a build writes last, per PDF. A build tool that runs the typesetter several
  // times leaves a whole PDF after each pass; only the last one is the build.
  const doneFile = (name) => {
    const stem = name.replace(/\.pdf$/i, '');
    return options.done ? resolve(options.done.replaceAll('{name}', stem)) : join(folder, `${stem}.fdb_latexmk`);
  };
  // The program that finds where two pages differ, and what it said, by the bytes compared.
  const spotlight = options.spotlight ? resolve(options.spotlight) : null;
  if (spotlight && !statSync(spotlight).isFile()) throw new Error(`${spotlight} is not a file`);
  const spotAnswers = new Map();
  const spotRegions = (beforePdf, beforePage, afterPdf, afterPage, key) => {
    const known = spotAnswers.get(key);
    if (known) return known;
    const args = ['regions', beforePdf, beforePage, beforePage, afterPdf, afterPage, afterPage].map(String);
    const [program, first] = /\.py$/i.test(spotlight) ? ['python3', ['-I', spotlight]]
      : /\.m?js$/i.test(spotlight) ? [process.execPath, [spotlight]] : [spotlight, []];
    const answer = new Promise((done) => {
      execFile(program, [...first, ...args], { timeout: 60000, maxBuffer: 16 * 1024 * 1024 }, (error, stdout) => {
        try {
          done(error ? null : JSON.parse(stdout));
        } catch {
          done(null);
        }
      });
    });
    spotAnswers.set(key, answer);
    // A bounded memory, and no memory of a failure.
    void answer.then((value) => { if (value === null) spotAnswers.delete(key); });
    if (spotAnswers.size > 400) spotAnswers.delete(spotAnswers.keys().next().value);
    return answer;
  };
  /** True while the PDF is newer than the file that marks the end of its build. */
  const stillBuilding = (name, pdfTime) => {
    try {
      return statSync(doneFile(name)).mtimeMs < pdfTime;
    } catch {
      return false; // no such file: nothing to wait for
    }
  };
  const port = options.port ?? 4178;
  const standalone = resolve(dirname(fileURLToPath(import.meta.url)), '../dist/standalone');
  const store = mkdtempSync(join(tmpdir(), 'sectile-watch-'));

  /** @type {Map<string, { name: string, dir: string, ring: any, settling: any, busy: boolean, next: number, fields: any }>} */
  const files = new Map();
  let dirs = 0;
  const clients = new Set();
  const broadcast = (event, data) => {
    for (const res of clients) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };
  const pathOf = (entry, snapshot) => join(entry.dir, `${snapshot.id}.pdf`);

  /** Copies the file as it is now and records it, unless it is unfinished or nothing new. */
  async function capture(name, stamp) {
    let entry = files.get(name);
    if (entry?.busy) return false;
    if (!entry) {
      entry = { name, dir: join(store, String(dirs++)), ring: null, settling: undefined, busy: false, next: 0, fields: null };
      await mkdir(entry.dir, { recursive: true });
      files.set(name, entry);
    }
    entry.busy = true;
    const part = join(entry.dir, 'incoming.part');
    try {
      await copyFile(join(folder, name), part);
      const copied = await stat(part);
      const after = await stat(join(folder, name));
      // Written to while it was copied: the next look takes it up again.
      if (after.size !== stamp.size || after.mtimeMs !== stamp.mtimeMs || copied.size !== stamp.size) return false;
      const { head, tail } = await edges(part, copied.size);
      if (!looksComplete(head, tail)) return false;
      const snapshot = { id: String(entry.next), hash: await hashOf(part), time: Math.round(stamp.mtimeMs) };
      if (!entry.ring) {
        entry.ring = new SnapshotRing(snapshot, keep);
        entry.next++;
        await rename(part, pathOf(entry, snapshot));
        broadcast('files', {});
        learn(name);
        return true;
      }
      const { added, dropped } = entry.ring.add(snapshot);
      // The same bytes as before: no build, no notice.
      if (!added) return false;
      entry.next++;
      await rename(part, pathOf(entry, snapshot));
      for (const old of dropped) await rm(pathOf(entry, old), { force: true });
      log(`rebuilt ${name}`);
      broadcast('change', { file: name, id: snapshot.id, time: snapshot.time });
      learn(name);
      return true;
    } catch {
      return false;
    } finally {
      await rm(part, { force: true }).catch(() => {});
      entry.busy = false;
    }
  }

  // The fields of each PDF's current state, read one file at a time after its build was
  // announced, so that a notice never waits for them. Pages learn of them by "files".
  const toRead = new Set();
  let readingFields = false;
  let stopped = false;
  function learn(name) {
    toRead.add(name);
    if (readingFields) return;
    readingFields = true;
    void (async () => {
      let learnt = false;
      while (toRead.size > 0 && !stopped) {
        const [next] = toRead;
        toRead.delete(next);
        const entry = files.get(next);
        if (!entry?.ring) continue;
        const head = entry.ring.head;
        const fields = await readFields(pathOf(entry, head));
        // Read from a state that is still the current one, else its successor is queued.
        if (!fields || entry.ring.head !== head) continue;
        if (JSON.stringify(fields) !== JSON.stringify(entry.fields)) learnt = true;
        entry.fields = fields;
      }
      readingFields = false;
      if (learnt && !stopped) broadcast('files', {});
    })();
  }

  async function names() {
    if (single) return [single];
    try {
      return (await readdir(folder)).filter((name) => isPlainPdfName(name)).sort();
    } catch {
      return [];
    }
  }

  /** One look at the folder. With `quiet` 0 a file counts as written at once. */
  async function look(quiet) {
    for (const name of await names()) {
      let info;
      try {
        info = await stat(join(folder, name));
      } catch {
        continue;
      }
      if (!info.isFile()) continue;
      const stamp = { size: info.size, mtimeMs: info.mtimeMs };
      const entry = files.get(name);
      // At the start whatever lies there is shown; later a PDF of an unfinished build waits.
      if (quiet !== 0 && stillBuilding(name, info.mtimeMs)) continue;
      const before = entry ? entry.settling : pending.get(name);
      let { state, ready } = settle(before, stamp, Date.now(), quiet);
      if (quiet === 0 && !before) ({ state, ready } = settle(state, stamp, Date.now(), 0));
      if (entry) entry.settling = state;
      else pending.set(name, state);
      if (ready) {
        await capture(name, stamp);
        const made = files.get(name);
        if (made) {
          made.settling = state;
          pending.delete(name);
        }
      }
    }
  }
  /** Settling state of files that have no snapshot yet. */
  const pending = new Map();

  const stateOf = (entry) => {
    // The hash names the bytes: a page keeps what it renders of a state under it.
    const brief = (snapshot) => (snapshot ? { id: snapshot.id, time: snapshot.time, hash: snapshot.hash } : null);
    const ring = entry.ring;
    return {
      file: entry.name, head: brief(ring.head), previous: brief(ring.previous), start: brief(ring.start),
      pinned: brief(ring.pinned), builds: ring.list().map(brief), keep: ring.keep,
      baseFolder: baseFolder !== null && fileSize(join(baseFolder, entry.name)) !== null,
    };
  };
  const json = (res, status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(body));
  };
  const known = (name) => {
    const entry = name !== null && isPlainPdfName(name) ? files.get(name) : undefined;
    return entry?.ring ? entry : null;
  };

  const page = () => {
    const html = readFileSync(join(standalone, 'index.html'), 'utf8');
    // "<" escaped: a name must not end the script.
    const flags = JSON.stringify({ api: API.slice(1), file: single, spotlight: spotlight !== null, name }).replaceAll('<', '\\u003c');
    const flag = `<script>window.__sectileWatch = ${flags};</script>\n    `;
    return html.replace('<script type="module"', `${flag}<script type="module"`);
  };

  const server = createServer((req, res) => {
    // Only pages of this server may talk to it: a foreign page that knows the port must
    // not read the PDFs through a name it lets point here.
    const host = req.headers.host ?? '';
    if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) {
      res.writeHead(403).end('forbidden');
      return;
    }
    let url;
    let path;
    try {
      url = new URL(req.url, 'http://localhost');
      path = decodeURIComponent(url.pathname);
    } catch {
      res.writeHead(400).end('bad request');
      return;
    }
    const reading = req.method === 'GET' || req.method === 'HEAD';

    if (path.startsWith(API)) {
      const [action, ...rest] = path.slice(API.length).split('/');
      const entry = known(url.searchParams.get('file'));
      if (action === 'pin' && req.method === 'POST' && rest.length === 0) {
        const done = entry?.ring.pin(url.searchParams.get('id') ?? entry.ring.head.id);
        if (!entry || !done) return json(res, 404, { error: 'no such state' });
        for (const old of done.dropped) rmSync(pathOf(entry, old), { force: true });
        return json(res, 200, stateOf(entry));
      }
      if (action === 'reset' && req.method === 'POST' && rest.length === 0) {
        if (!entry) return json(res, 404, { error: 'no such file' });
        for (const old of entry.ring.reset().dropped) rmSync(pathOf(entry, old), { force: true });
        // Other pages that show this file learn that its earlier states are gone.
        broadcast('change', { file: entry.name, id: entry.ring.head.id, time: entry.ring.head.time });
        return json(res, 200, stateOf(entry));
      }
      if (!reading) {
        res.writeHead(405).end('method not allowed');
        return;
      }
      if (action === 'files' && rest.length === 0) {
        const list = [...files.values()].filter((item) => item.ring).map((item) => ({
          name: item.name, time: item.ring.head.time, builds: item.ring.list().length - 1, hash: item.ring.head.hash,
          size: fileSize(pathOf(item, item.ring.head)),
          pages: item.fields?.pages ?? null, title: item.fields?.title ?? null,
          subject: item.fields?.subject ?? null, keywords: item.fields?.keywords ?? null,
        })).sort((a, b) => (a.name < b.name ? -1 : 1));
        return json(res, 200, { folder, folderShown: homePath(folder), files: list, shelves: single ? [] : shelve(list, kinds) });
      }
      if (action === 'state' && rest.length === 0) {
        return entry ? json(res, 200, stateOf(entry)) : json(res, 404, { error: 'no such file' });
      }
      if (action === 'snapshot' && rest.length === 2) {
        const item = known(rest[1]);
        const snapshot = item?.ring.find(rest[0]);
        const size = snapshot ? fileSize(pathOf(item, snapshot)) : null;
        if (size === null) return json(res, 404, { error: 'no such state' });
        return sendFile(req, res, pathOf(item, snapshot), size);
      }
      if (action === 'base' && rest.length === 1 && baseFolder && isPlainPdfName(rest[0])) {
        const file = join(baseFolder, rest[0]);
        const size = fileSize(file);
        if (size !== null) return sendFile(req, res, file, size);
      }
      if (action === 'spotlight' && rest.length === 0 && spotlight && entry) {
        // Where page `page` of state `head` differs from page `basePage` of state `against`
        // (a state's id, or "base" for the base folder). Pages count from 0.
        const number = (name) => (/^\d{1,6}$/.test(url.searchParams.get(name) ?? '') ? Number(url.searchParams.get(name)) + 1 : null);
        const [page, basePage] = [number('page'), number('basePage')];
        const head = entry.ring.find(url.searchParams.get('head') ?? '');
        const against = url.searchParams.get('against') ?? '';
        const before = against === 'base' ? null : entry.ring.find(against);
        const beforePdf = against === 'base' ? (baseFolder ? join(baseFolder, entry.name) : null) : before ? pathOf(entry, before) : null;
        if (page === null || basePage === null || !head || !beforePdf || fileSize(beforePdf) === null) {
          return json(res, 404, { error: 'no such pages' });
        }
        const key = `${entry.name}\u0000${against === 'base' ? `base:${statSync(beforePdf).mtimeMs}` : before.hash}:${basePage}\u0000${head.hash}:${page}`;
        spotRegions(beforePdf, basePage, pathOf(entry, head), page, key)
          .then((answer) => (answer ? json(res, 200, answer) : json(res, 502, { error: 'the spotlight program gave no answer' })));
        return;
      }
      if (action === 'events' && rest.length === 0) {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
        res.write(': sectile watch\n\n');
        clients.add(res);
        req.on('close', () => clients.delete(res));
        return;
      }
      return json(res, 404, { error: 'not found' });
    }

    if (!reading) {
      res.writeHead(405).end('method not allowed');
      return;
    }
    if (path === '/' || path === '/index.html') {
      const body = Buffer.from(page());
      res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-store', 'Content-Length': body.length });
      res.end(req.method === 'HEAD' ? undefined : body);
      return;
    }
    // A PDF of the watched folder, as it lies there.
    const name = path.slice(1);
    if (isPlainPdfName(name) && (single ? name === single : true)) {
      const size = fileSize(join(folder, name));
      if (size !== null) return sendFile(req, res, join(folder, name), size);
    }
    const file = safeJoin(standalone, path.slice(1));
    const size = file ? fileSize(file) : null;
    if (file === null || size === null) {
      res.writeHead(404).end('not found');
      return;
    }
    sendFile(req, res, file, size);
  });

  await look(0);
  let looking = false;
  const timer = setInterval(() => {
    if (looking) return;
    looking = true;
    look(undefined).finally(() => { looking = false; });
  }, POLL_MS);
  // Keeps proxies and the browser from closing an idle event stream.
  const beat = setInterval(() => { for (const res of clients) res.write(': still here\n\n'); }, 20000);

  await new Promise((done, failed) => {
    server.once('error', failed);
    server.listen(port, '127.0.0.1', done);
  }).catch((error) => {
    clearInterval(timer);
    clearInterval(beat);
    rmSync(store, { recursive: true, force: true });
    throw error;
  });

  return {
    url: `http://127.0.0.1:${port}/${single ? `?file=${encodeURIComponent(single)}` : ''}`,
    store,
    stop() {
      if (stopped) return;
      stopped = true;
      clearInterval(timer);
      clearInterval(beat);
      for (const res of clients) res.end();
      server.close();
      server.closeAllConnections?.();
      rmSync(store, { recursive: true, force: true });
    },
  };
}

/** The command: parses the arguments, starts the server and stops it on Ctrl+C. */
export async function watchCommand(args, fail) {
  let target = null;
  const options = { port: undefined, base: null, keep: undefined, done: null, spotlight: null, kinds: null, title: null };
  let openPage = false;
  const number = (name, value) => {
    const n = Number(value);
    if (!Number.isInteger(n) || n < 1) fail(`${name} needs a whole number`);
    return n;
  };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--port') options.port = number('--port', args[++i]);
    else if (args[i] === '--keep') options.keep = number('--keep', args[++i]);
    else if (args[i] === '--spotlight') options.spotlight = args[++i] ?? fail('--spotlight needs a program');
    else if (args[i] === '--done') options.done = args[++i] ?? fail('--done needs a file name');
    else if (args[i] === '--kinds') options.kinds = args[++i] ?? fail('--kinds needs a list of kinds');
    else if (args[i] === '--title') options.title = args[++i] ?? fail('--title needs a name');
    else if (args[i] === '--base') options.base = args[++i] ?? fail('--base needs a folder');
    else if (args[i] === '--open') openPage = true;
    else if (args[i] === '-h' || args[i] === '--help') return console.log(WATCH_USAGE);
    else if (args[i].startsWith('-')) fail(`unknown option ${args[i]}\n\n${WATCH_USAGE}`);
    else if (target === null) target = args[i];
    else fail(`only one folder or PDF can be watched\n\n${WATCH_USAGE}`);
  }
  if (target === null) fail(`no folder or PDF given\n\n${WATCH_USAGE}`);
  if (!existsSync(target)) fail(`no such file or folder: ${target}`);
  const here = dirname(fileURLToPath(import.meta.url));
  if (!existsSync(join(here, '../dist/standalone/index.html')) || !existsSync(join(here, '../dist/lib/core.js'))) {
    fail('the viewer is not built. Run "npm run build" first.');
  }
  let running;
  try {
    running = await startWatch({ target, ...options });
  } catch (error) {
    fail(error.code === 'EADDRINUSE' ? `port ${options.port ?? 4178} is in use; choose another with --port` : error.message);
  }
  console.log(`sectile watch: ${running.url}`);
  console.log(`watching ${resolve(target)}; earlier states in ${running.store} until the server stops (Ctrl+C)`);
  const stop = () => {
    running.stop();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  process.on('exit', () => running.stop());
  if (openPage) {
    const opener = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open';
    spawn(opener, [running.url], { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
  }
}
