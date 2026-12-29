// What `sectile watch` answers under its own path prefix, one function per action, and how it
// sends a file.
import { createReadStream, rmSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { extname, join, sep } from 'node:path';

export const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.pdf': 'application/pdf', '.wasm': 'application/wasm', '.css': 'text/css', '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
};

/** Sends a file, whole or the range asked for. */
export function sendFile(req, res, file, size) {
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
export function fileSize(file) {
  try {
    const info = statSync(file);
    return info.isFile() ? info.size : null;
  } catch {
    return null;
  }
}

/** A path as one writes it: inside the home folder from `~`. */
function homePath(path, home = homedir()) {
  if (!home || home === sep) return path;
  if (path === home) return '~';
  return path.startsWith(home + sep) ? `~${sep}${path.slice(home.length + 1)}` : path;
}

const json = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(body));
};

/** The copy of the PDF that `against` names (a state's id, or "base") and what names its bytes, or null. */
function earlier({ baseFolder, pathOf }, entry, against) {
  if (against === 'base') {
    const file = baseFolder ? join(baseFolder, entry.name) : null;
    if (!file || fileSize(file) === null) return null;
    const { size, mtimeMs } = statSync(file);
    return { file, key: `base:${size}:${mtimeMs}` };
  }
  const found = entry.ring.find(against);
  const file = found ? pathOf(entry, found) : null;
  return file && fileSize(file) !== null ? { file, key: found.hash } : null;
}

/** What difftych says of state `head` against state `against`. */
function compareAnswer(watch) {
  const { pathOf, difftych } = watch;
  return ({ res, url, entry }) => {
    const head = entry?.ring.find(url.searchParams.get('head') ?? '');
    const before = head ? earlier(watch, entry, url.searchParams.get('against') ?? '') : null;
    if (!before) return json(res, 404, { error: 'no such state' });
    if (!difftych.runner) return json(res, 503, { error: difftych.reason });
    const job = { name: entry.name, key: `${before.key}:${head.hash}`, before: before.file, after: pathOf(entry, head) };
    const leave = difftych.runner.compare(job, ({ status, bytes, reason }) => {
      if (!bytes) return json(res, status, { error: reason });
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Content-Length': bytes.length }).end(bytes);
    });
    res.on('close', leave);
  };
}

/** Where page `page` of state `head` differs from page `basePage` of state `against`; pages from 0. */
function spotsAnswer(watch) {
  const { pathOf, spotlight, spotRegions } = watch;
  return ({ res, url, entry }) => {
    if (!spotlight || !entry) return json(res, 404, { error: 'not found' });
    const number = (name) => (/^\d{1,6}$/.test(url.searchParams.get(name) ?? '') ? Number(url.searchParams.get(name)) + 1 : null);
    const [page, basePage] = [number('page'), number('basePage')];
    const head = entry.ring.find(url.searchParams.get('head') ?? '');
    const before = earlier(watch, entry, url.searchParams.get('against') ?? '');
    if (page === null || basePage === null || !head || !before) return json(res, 404, { error: 'no such pages' });
    const key = `${entry.name}\u0000${before.key}:${basePage}\u0000${head.hash}:${page}`;
    return void spotRegions(before.file, basePage, pathOf(entry, head), page, key)
      .then((answer) => (answer ? json(res, 200, answer) : json(res, 502, { error: 'the spotlight program gave no answer' })));
  };
}

/**
 * The answers of the server `watch`, which holds its states and its event streams. The
 * function returned answers one request for `action`, with `rest` the parts of the path after it.
 */
export function watchApi(watch) {
  const { files, pathOf, broadcast, clients, folder, baseFolder, single, kinds, shelve, isPlainPdfName } = watch;
  const spots = spotsAnswer(watch);
  const compare = compareAnswer(watch);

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
  const known = (name) => {
    const entry = name !== null && isPlainPdfName(name) ? files.get(name) : undefined;
    return entry?.ring ? entry : null;
  };
  const drop = (entry, snapshots) => {
    for (const old of snapshots) rmSync(pathOf(entry, old), { force: true });
  };
  const notFound = (res) => json(res, 404, { error: 'not found' });

  function pin({ res, url, entry }) {
    const done = entry?.ring.pin(url.searchParams.get('id') ?? entry.ring.head.id);
    if (!entry || !done) return json(res, 404, { error: 'no such state' });
    drop(entry, done.dropped);
    return json(res, 200, stateOf(entry));
  }

  function reset({ res, entry }) {
    if (!entry) return json(res, 404, { error: 'no such file' });
    drop(entry, entry.ring.reset().dropped);
    // Other pages that show this file learn that its earlier states are gone.
    broadcast('change', { file: entry.name, id: entry.ring.head.id, time: entry.ring.head.time });
    return json(res, 200, stateOf(entry));
  }

  function list({ res }) {
    const listed = [...files.values()].filter((item) => item.ring).map((item) => ({
      name: item.name, time: item.ring.head.time, builds: item.ring.list().length - 1, hash: item.ring.head.hash,
      size: fileSize(pathOf(item, item.ring.head)),
      pages: item.fields?.pages ?? null, title: item.fields?.title ?? null,
      subject: item.fields?.subject ?? null, keywords: item.fields?.keywords ?? null,
    })).sort((a, b) => (a.name < b.name ? -1 : 1));
    return json(res, 200, { folder, folderShown: homePath(folder), files: listed, shelves: single ? [] : shelve(listed, kinds) });
  }

  function state({ res, entry }) {
    return entry ? json(res, 200, stateOf(entry)) : json(res, 404, { error: 'no such file' });
  }

  function snapshot({ req, res, rest: [id, name] }) {
    const item = known(name);
    const found = item?.ring.find(id);
    const size = found ? fileSize(pathOf(item, found)) : null;
    if (size === null) return json(res, 404, { error: 'no such state' });
    return sendFile(req, res, pathOf(item, found), size);
  }

  function base({ req, res, rest: [name] }) {
    if (!baseFolder || !isPlainPdfName(name)) return notFound(res);
    const file = join(baseFolder, name);
    const size = fileSize(file);
    return size === null ? notFound(res) : sendFile(req, res, file, size);
  }

  function events({ req, res }) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
    res.write(': sectile watch\n\n');
    clients.add(res);
    req.on('close', () => clients.delete(res));
  }

  // By action: the parts of the path after it, and the function that answers. What changes
  // the states is asked for with POST, all else is read.
  const changing = { pin: [0, pin], reset: [0, reset] };
  const reading = {
    files: [0, list], state: [0, state], snapshot: [2, snapshot], base: [1, base], compare: [0, compare], spotlight: [0, spots],
    events: [0, events],
  };

  return (req, res, { action, rest, url, reading: isReading }) => {
    const table = req.method === 'POST' ? changing : isReading ? reading : {};
    const [parts, answer] = Object.hasOwn(table, action) ? table[action] : [];
    if (answer && parts === rest.length) answer({ req, res, url, rest, entry: known(url.searchParams.get('file')) });
    else if (!isReading) res.writeHead(405).end('method not allowed');
    else notFound(res);
  };
}
