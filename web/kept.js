// What was open stays in the page when the reader goes to the list or to another PDF: its viewer
// is hidden and put to rest, not taken away. Opened again it is shown as it was left, at once:
// nothing is read or drawn a second time. Kept in memory only, never in the browser's storage,
// and within a bound; a reload starts empty.
import { sectionsFor } from './collection.js';
import { blocks, state } from './state.js';

const MB = 1024 * 1024;

/** A phone, or a machine that says it has little memory: as the viewer tells it for its previews. */
const small = () => (navigator.deviceMemory !== undefined && navigator.deviceMemory <= 4) || Math.min(screen.width, screen.height) < 600;

/**
 * What a hidden viewer holds, in bytes, as measured in Chromium as memory of the whole browser
 * with one to eight viewers hidden (PDFs of 60 pages, previews of 6, 21 and 46 MB by their
 * pixels: 38, 55 and 122 MB each):
 * - its previews at 10 bytes a pixel: the browser holds more of a canvas than its 4 bytes a
 *   pixel, 2 to 2.6 times as much;
 * - the bytes of its PDFs, which its worker has read;
 * - 16 MB for that worker, and 0.15 MB for each page: its text, and its place in the search and
 *   in the model.
 */
const PER_PIXEL = 10;
const BESIDE = 16 * MB;
const BESIDE_PER_PAGE = 0.15 * MB;

/**
 * How much the hidden viewers may hold together, in bytes.
 *
 * A desktop keeps 512 MB: an overview of 360 pages at the usual zoom is counted as 160 MB
 * (measured: 90 to 150), a PDF of 60 pages as 40 MB (measured: 38), so three such overviews or
 * a dozen such PDFs stay; on a screen of twice the pixels the overview is 430 MB and stays
 * alone. A phone keeps 128 MB: there the viewer makes previews only of what was looked at, and
 * a PDF of 100 pages is about 70 MB. Where the browser says how much memory the device has,
 * never more than a sixteenth of it: 64 MB of 1 GB.
 */
function bound() {
  const most = (small() ? 128 : 512) * MB;
  const device = navigator.deviceMemory;
  return device === undefined ? most : Math.min(most, (device * 1024 * MB) / 16);
}
const BOUND = bound();

/** The hidden viewers by what they show, the one used longest ago first. */
const kept = new Map();
/** Viewers whose PDFs are read through: only these are worth keeping. */
const read = new WeakSet();

/** The addresses of the PDFs a viewer shows. */
const urlsOf = (viewer) => (viewer.dataset.entry ? [viewer.src] : viewer.sources.map((source) => source.url));
/** An overview is known by its PDFs, whatever their order: its group may be renamed and arranged anew. */
const overview = (urls) => `several:${[...urls].sort((a, b) => String(a).localeCompare(String(b))).join(' ')}`;
const keyOf = (viewer) => viewer.dataset.entry ?? overview(urlsOf(viewer));

/** What edits the sections in each viewer. */
const editors = new WeakMap();

/** A new viewer of the page: it can be kept once its PDFs are read. `edit` edits its sections. */
export function keepable(viewer, edit) {
  viewer.addEventListener('ready', () => read.add(viewer));
  editors.set(viewer, edit);
}

function bytesOf(viewer) {
  const urls = new Set(urlsOf(viewer));
  const files = state.entries.filter((entry) => urls.has(entry.url)).reduce((sum, entry) => sum + entry.size, 0);
  return viewer.previews.pixels * PER_PIXEL + files + BESIDE + BESIDE_PER_PAGE * (viewer.model?.numPages ?? 0);
}

/** Takes viewers away, the one used longest ago first, until the rest is within the bound. */
function trim() {
  let held = [...kept.values()].reduce((sum, { bytes }) => sum + bytes, 0);
  for (const [key, { viewer, bytes }] of kept) {
    if (held <= BOUND) break;
    held -= bytes;
    kept.delete(key);
    viewer.remove();
  }
}

/**
 * The viewer leaves the screen. Kept, it is hidden and at rest: it draws and reads nothing, has
 * no place in the order of the keyboard and is not read out. One that is still reading its
 * PDFs, or that alone holds more than the bound, is taken away as before.
 */
export function stow(viewer) {
  if (!read.has(viewer)) return viewer.remove();
  // It comes back for reading: editing ends here, and what was changed is kept as it is.
  editors.get(viewer)?.stop();
  viewer.close();
  viewer.paused = true;
  viewer.hidden = true;
  const key = keyOf(viewer);
  kept.delete(key);
  kept.set(key, { viewer, bytes: bytesOf(viewer) });
  trim();
}

/** The viewer kept for a PDF, still hidden, or null. */
export function keptFor(id) {
  const viewer = kept.get(String(id))?.viewer ?? null;
  kept.delete(String(id));
  return viewer;
}

/**
 * The viewer kept for an overview of these PDFs, still hidden, or null. It holds them in this
 * order under these keys: what they are called it takes in place. One of another order would
 * have to draw every page under another number: it is taken away, and the overview read anew.
 */
export function keptOverview(sources) {
  const key = overview(sources.map((source) => source.url));
  const viewer = kept.get(key)?.viewer;
  if (!viewer) return null;
  kept.delete(key);
  const listed = (list) => JSON.stringify(list.map(({ url, key: own }) => [url, own]));
  if (listed(sources) === listed(viewer.sources)) return viewer;
  viewer.remove();
  return null;
}

/** Shows a kept viewer again, with the page's controls in its toolbar, and ends its rest. */
export function wake(viewer, ...controls) {
  viewer.append(...controls);
  viewer.hidden = false;
  // Not before it has its place on the screen: it measures itself now.
  viewer.paused = false;
}

/**
 * What left the list is freed: no viewer is kept of a PDF that was removed, and none of an
 * overview whose PDFs are no longer one group, such as after one was added or taken out.
 */
export function freeGone() {
  const urls = new Set(state.entries.map((entry) => entry.url));
  const groups = new Set(blocks().filter((block) => block.kind === 'lecture' && block.combined)
    .map((block) => overview(block.entries.filter(({ entry }) => entry.problem === null).map(({ entry }) => entry.url))));
  for (const [key, { viewer }] of kept) {
    if (viewer.dataset.entry ? urls.has(viewer.src) : groups.has(key)) continue;
    kept.delete(key);
    viewer.remove();
  }
}

/** Sections that were removed in the list meanwhile go from the kept viewer of that PDF too. */
export function withoutRemoved(viewer, entry) {
  const given = viewer.dataset.sections;
  if (!given || given === 'null') return;
  const pages = viewer.model?.numPages ?? entry.pages;
  if (sectionsFor(state.sections, { name: entry.name, pages, alone: state.entries.length === 1 }) !== null) return;
  delete viewer.dataset.sections;
  viewer.outline = null;
}
