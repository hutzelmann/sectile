// `sectile embed <site>` writes the folder "sectile" into a web site, with all the viewer needs,
// and prints the lines that put it into a page. Run again it updates that folder; a folder it
// did not write it leaves alone.
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, rmdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { EXTENSION_FILES, VIEWER_FILES, sectileVersion, viewerEntries, viewerHash } from './viewer-files.mjs';

const FOLDER = 'sectile';
/** In the folder: who wrote it and what, so that a later run knows what it may replace. */
const MARKER = 'sectile-embed.json';

const LINES = [
  `<script type="module" src="${FOLDER}/sectile.js"></script>`,
  '<sectile-viewer src="deck.pdf" deep-links style="height: 80vh"></sectile-viewer>',
];

/** The files an earlier run wrote there; null for a folder that is not ours. */
function written(folder) {
  try {
    const marker = JSON.parse(readFileSync(join(folder, MARKER), 'utf8'));
    return marker.writtenBy === 'sectile embed' && Array.isArray(marker.files) ? marker.files : null;
  } catch {
    return null;
  }
}

/** What may be replaced in `folder`: nothing in a new or empty one; fails for one of others. */
function replaceable(folder, fail) {
  const found = lstatSync(folder, { throwIfNoEntry: false });
  if (!found) return [];
  const ours = found.isDirectory() ? written(folder) : null;
  if (ours) return ours;
  if (found.isDirectory() && readdirSync(folder).length === 0) return [];
  return fail(`${folder} was not written by "sectile embed" (it has no ${MARKER}); it is left as it is. `
    + 'Move it away or give another folder of the site.');
}

/** Removes the files of an earlier run, and folders that they leave empty. Other files stay. */
function remove(folder, files) {
  const inside = files.map((file) => resolve(folder, String(file))).filter((path) => path.startsWith(folder + sep));
  for (const path of inside) rmSync(path, { force: true });
  for (const path of inside) {
    for (let parent = dirname(path); parent !== folder; parent = dirname(parent)) {
      if (!existsSync(parent) || readdirSync(parent).length > 0) break;
      rmdirSync(parent);
    }
  }
}

function write(folder, entries, version) {
  mkdirSync(folder, { recursive: true });
  // First, so that a run that is interrupted leaves a folder the next one may replace.
  const marker = { writtenBy: 'sectile embed', sectile: version, files: entries.map((entry) => entry.name) };
  writeFileSync(join(folder, MARKER), `${JSON.stringify(marker, null, 2)}\n`);
  for (const { name, data } of entries) {
    const path = join(folder, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, data);
  }
}

export function embedCommand(args, fail, usage) {
  const json = args.includes('--json');
  const rest = args.filter((arg) => arg !== '--json');
  const unknown = rest.find((arg) => arg.startsWith('-'));
  if (unknown) fail(`unknown option ${unknown}\n\n${usage}`);
  if (rest.length !== 1) fail(`give the folder of your web site\n\n${usage}`);
  const site = resolve(rest[0]);
  if (!statSync(site, { throwIfNoEntry: false })?.isDirectory()) fail(`no such folder: ${rest[0]}`);

  const entries = viewerEntries([...VIEWER_FILES, ...EXTENSION_FILES], fail);
  const folder = join(site, FOLDER);
  const old = replaceable(folder, fail);
  const updated = old.length > 0;
  remove(folder, old);
  const version = sectileVersion();
  write(folder, entries, version);

  const bytes = entries.reduce((sum, entry) => sum + entry.data.length, 0);
  if (json) {
    console.log(JSON.stringify({ folder, files: entries.length, bytes, updated, sectile: version, viewer: viewerHash(entries), html: LINES }));
    return;
  }
  console.log(`${folder}  (${updated ? 'updated, ' : ''}${entries.length} files, ${(bytes / 1e6).toFixed(1)} MB)

Put these lines into a page in ${site}, with your PDF beside it as deck.pdf:

${LINES.join('\n')}

Serve the site over HTTP: a page opened as a file does not show the viewer.`);
}
