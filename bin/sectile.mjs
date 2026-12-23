#!/usr/bin/env node
// sectile command line. `sectile pack <pdf>` writes the zip to upload to Moodle;
// `sectile watch <folder>` shows a build folder and follows its rebuilds (see watch.mjs).
import { existsSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { crc32, deflateRawSync } from 'node:zlib';

const USAGE = `Usage: sectile pack <deck.pdf> [more.pdf ...] [-o <out.zip>] [--keep-name]
                   [--back <url>] [--back-label <text>]
                   [--outside <url>] [--outside-label <text>] [--json]

Writes a zip with the standalone viewer and the PDF as deck.pdf. Upload the zip to a
Moodle File resource, unzip it there and set index.html as main file, or unpack it on
any web server.

Further PDFs keep their names; open them with index.html?file=<name>.pdf.
Without -o the zip is written beside the first PDF as <name>-sectile.zip.
  --keep-name         the first PDF keeps its name too; index.html opens it by default
  --back <url>        a link at the start of the toolbar, such as back to the course
  --back-label <text> its name (default "Back")
  --outside <url>     shown instead of the link back while the page is inside a frame
                      (the Moodle app shows HTML resources so): opens the address
                      outside the frame, such as the resource's own view.php
  --outside-label <text> its name (default "Open in browser")
  --json              print one line of JSON: zip, bytes, files, pdf, sectile, viewer
Previews and texts are kept in the reader's browser under each PDF's SHA-256.

       sectile watch <folder-or-pdf> [--port N] [--base <folder>] [--keep N] [--quiet <ms>] [--merge <s>] [--done <file>] [--busy <file>] [--spotlight <program>] [--kinds <list>] [--title <name>] [--open]

Shows the PDFs of a build folder in the viewer on a local address, updates the page when
a PDF is rebuilt and flags what changed. See "sectile watch --help".`;

const fail = (message) => {
  console.error(`sectile: ${message}`);
  process.exit(1);
};

/** All files below a folder, as paths relative to it, sorted. */
function listFiles(root, sub = '') {
  const out = [];
  for (const name of readdirSync(join(root, sub)).sort()) {
    const rel = sub ? `${sub}/${name}` : name;
    if (statSync(join(root, rel)).isDirectory()) out.push(...listFiles(root, rel));
    else out.push(rel);
  }
  return out;
}

/** Builds a zip archive from named byte arrays. */
export function zip(entries) {
  const chunks = [];
  const central = [];
  let offset = 0;
  // A fixed date keeps the archive identical for identical input.
  const dosTime = 0;
  const dosDate = ((2026 - 1980) << 9) | (1 << 5) | 1;
  for (const { name, data } of entries) {
    const nameBytes = Buffer.from(name, 'utf8');
    const deflated = deflateRawSync(data, { level: 9 });
    const stored = deflated.length >= data.length;
    const body = stored ? data : deflated;
    const head = Buffer.alloc(26);
    head.writeUInt16LE(20, 0); // version needed
    head.writeUInt16LE(0x0800, 2); // UTF-8 names
    head.writeUInt16LE(stored ? 0 : 8, 4);
    head.writeUInt16LE(dosTime, 6);
    head.writeUInt16LE(dosDate, 8);
    head.writeUInt32LE(crc32(data), 10);
    head.writeUInt32LE(body.length, 14);
    head.writeUInt32LE(data.length, 18);
    head.writeUInt16LE(nameBytes.length, 22);
    head.writeUInt16LE(0, 24);
    const local = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), head, nameBytes, body]);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4); // version made by
    head.copy(entry, 6);
    entry.writeUInt32LE(offset, 42);
    central.push(Buffer.concat([entry, nameBytes]));
    chunks.push(local);
    offset += local.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, directory, end]);
}

const sha256 = (data) => createHash('sha256').update(data).digest('hex');

/** The version of this sectile: package version and, in a git checkout, the commit (dirty when changed). */
function sectileVersion(root) {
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

/**
 * What the standalone page reads before it shows a PDF: the PDF opened by default, the cache
 * key of each PDF and a link back. Written into index.html as JSON; "<" is escaped so that no
 * text in it can end the script element.
 */
export function packConfigScript(config) {
  const json = JSON.stringify(config).replace(/</g, '\\u003c');
  return `<script type="application/json" id="sectile-pack">${json}</script>`;
}

/** index.html of the standalone folder with the pack's configuration and the default PDF's name. */
export function configureIndex(html, config) {
  const marker = '<script type="module" src="./page.js"></script>';
  if (!html.includes(marker)) throw new Error('index.html of the standalone folder has no page.js script');
  const name = config.file.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return html
    .replace('The slides are in the file deck.pdf beside this page.', `The slides are in the file ${name} beside this page.`)
    .replace(marker, `${packConfigScript(config)}\n    ${marker}`);
}

/**
 * The sections files that go with the PDFs: `<name>.sections.txt` beside each, under the name
 * it has in the zip, and the `sections.txt` of the first folder that has one. A block that
 * names a PDF by another name than it gets is renamed with it.
 */
function sectionsEntries(pdfs, packed) {
  const renamed = new Map(pdfs.map((path, i) => [basename(path).toLowerCase(), packed[i].name]));
  const read = (path) => Buffer.from(readFileSync(path, 'utf8').replace(/^(file[ \t]*:[ \t]*)(.*?)[ \t]*$/gim,
    (line, key, name) => `${key}${renamed.get(name.toLowerCase()) ?? name}`), 'utf8');
  const stem = (name) => name.slice(0, -extname(name).length);
  const entries = pdfs.flatMap((path, i) => {
    const beside = join(dirname(path), `${stem(basename(path))}.sections.txt`);
    return existsSync(beside) ? [{ name: `${stem(packed[i].name)}.sections.txt`, data: read(beside) }] : [];
  });
  const shared = pdfs.map((path) => join(dirname(path), 'sections.txt')).find((path) => existsSync(path));
  return shared ? [...entries, { name: 'sections.txt', data: read(shared) }] : entries;
}

function pack(args) {
  const pdfs = [];
  let out = null;
  let keepName = false;
  let back = null;
  let backLabel = 'Back';
  let outside = null;
  let outsideLabel = 'Open in browser';
  let json = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '-o' || args[i] === '--output') out = args[++i] ?? fail('-o needs a file name');
    else if (args[i] === '--keep-name') keepName = true;
    else if (args[i] === '--back') back = args[++i] ?? fail('--back needs an address');
    else if (args[i] === '--back-label') backLabel = args[++i] ?? fail('--back-label needs a text');
    else if (args[i] === '--outside') outside = args[++i] ?? fail('--outside needs an address');
    else if (args[i] === '--outside-label') outsideLabel = args[++i] ?? fail('--outside-label needs a text');
    else if (args[i] === '--json') json = true;
    else if (args[i].startsWith('-')) fail(`unknown option ${args[i]}\n\n${USAGE}`);
    else pdfs.push(args[i]);
  }
  if (pdfs.length === 0) fail(`no PDF given\n\n${USAGE}`);
  if (back !== null && !/^https?:\/\/[^\s]+$/i.test(back)) fail(`--back needs an http or https address: ${back}`);
  if (!backLabel.trim()) fail('--back-label needs a text');
  if (outside !== null && !/^https?:\/\/[^\s]+$/i.test(outside)) fail(`--outside needs an http or https address: ${outside}`);
  if (!outsideLabel.trim()) fail('--outside-label needs a text');

  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const standalone = join(root, 'dist/standalone');
  if (!existsSync(join(standalone, 'index.html'))) {
    fail(`the viewer is not built: ${standalone} is missing. Run "npm run build" first.`);
  }

  const entries = listFiles(standalone).map((name) => ({ name, data: readFileSync(join(standalone, name)) }));
  // The viewer without any PDF or configuration: what changes when sectile changes.
  const viewer = sha256(entries.map((entry) => `${entry.name}\0${sha256(entry.data)}\n`).join(''));
  const taken = new Set(entries.map((entry) => entry.name.toLowerCase()));
  const keys = {};
  const packed = [];
  pdfs.forEach((path, i) => {
    if (!existsSync(path) || !statSync(path).isFile()) fail(`no such file: ${path}`);
    if (extname(path).toLowerCase() !== '.pdf') fail(`not a PDF file: ${path}`);
    const data = readFileSync(path);
    if (data.subarray(0, 5).toString('latin1') !== '%PDF-') fail(`not a PDF file: ${path}`);
    const name = i === 0 && !keepName ? 'deck.pdf' : basename(path);
    // The same rule as the viewer's ?file= parameter, so that every packed PDF can be opened.
    // oxlint-disable-next-line no-control-regex -- a plain name holds no control character
    if (!/^[^/\\:?#%\u0000-\u001f]+\.pdf$/i.test(name) || name.startsWith('.')) {
      fail(`${name} cannot be opened with ?file=; rename it (no ":", "?", "#", "%" and no leading dot)`);
    }
    if (taken.has(name.toLowerCase())) fail(`two files would be named ${name} in the zip`);
    taken.add(name.toLowerCase());
    keys[name] = sha256(data);
    packed.push({ name, sha256: keys[name], bytes: data.length });
    entries.push({ name, data });
  });

  entries.push(...sectionsEntries(pdfs, packed));

  const config = { file: packed[0].name, keys };
  if (back !== null) config.back = { href: back, label: backLabel.trim() };
  if (outside !== null) config.outside = { href: outside, label: outsideLabel.trim() };
  const index = entries.find((entry) => entry.name === 'index.html');
  try {
    index.data = Buffer.from(configureIndex(index.data.toString('utf8'), config), 'utf8');
  } catch (error) {
    fail(error.message);
  }

  const target = resolve(out ?? join(dirname(pdfs[0]), `${basename(pdfs[0], extname(pdfs[0]))}-sectile.zip`));
  const same = (a, b) => existsSync(a) && existsSync(b) && realpathSync(a) === realpathSync(b);
  if (pdfs.some((path) => same(path, target))) fail(`the output ${target} is one of the PDFs; it would be overwritten`);
  const bytes = zip(entries);
  writeFileSync(target, bytes);
  if (json) {
    console.log(JSON.stringify({
      zip: target, bytes: bytes.length, files: entries.length, sha256: sha256(bytes),
      pdf: packed[0], pdfs: packed, sectile: sectileVersion(root), viewer,
    }));
  } else {
    console.log(`${target}  (${entries.length} files, ${(bytes.length / 1e6).toFixed(1)} MB)`);
  }
}

// Run only when called as a program (also through the npm bin symlink), not when imported.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, ...rest] = process.argv.slice(2);
  if (command === 'pack') pack(rest);
  else if (command === 'watch') await (await import('./watch.mjs')).watchCommand(rest, fail);
  else if (command === undefined || command === '-h' || command === '--help' || command === 'help') console.log(USAGE);
  else fail(`unknown command ${command}\n\n${USAGE}`);
}
