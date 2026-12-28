// What the cards of a lecture are called: what heads them in the viewer, so that both agree.
import { buildDeckModel, buildModel, resolveLeafMode } from './sectile.js';
import { sectionsFor, stemOf } from './collection.js';

const made = new Map();

const shown = new WeakMap();
/** The pages a PDF shows, one that builds up in steps counted once; the count of the file until its page labels are read. */
export function pagesShown(entry) {
  if (!entry.pages || !entry.heading) return entry.pages;
  if (!shown.has(entry)) shown.set(entry, buildModel({ ...entry.heading.raw, outline: [] }).frames.length);
  return shown.get(entry);
}

const own = new WeakMap();
/** Whether a PDF brings sections of its own, as far as its first reading tells; true while that is not known. */
export function ownSections(entry) {
  if (!entry.heading) return true;
  if (!own.has(entry)) own.set(entry, buildModel(entry.heading.raw).headings.length > 0);
  return own.get(entry);
}

/** How the viewer takes one PDF of a lecture into its model. */
function sourceOf({ entry, key, title }, kept) {
  const { raw, firstTitle } = entry.heading;
  const found = sectionsFor(kept, { name: entry.name, pages: entry.pages, alone: false });
  const outlined = found?.items ? { ...raw, outline: found.items } : raw;
  const slides = buildModel({ ...outlined, outline: [] }).frames.length;
  return { raw: outlined, key, title, name: entry.name, firstTitle, settings: { leafBookmarks: resolveLeafMode(outlined, slides, 'auto') } };
}

function headingsOf(parts, kept) {
  const id = JSON.stringify(parts.map(({ entry, key, title }) => [entry.id, key, title, kept.get(stemOf(entry.name))]));
  if (!made.has(id)) made.set(id, buildDeckModel(parts.map((part) => sourceOf(part, kept))).sources.map((source) => source.title));
  return made.get(id);
}

/**
 * The block with the labels of its cards. A card keeps its number and title where the title is
 * the heading too; else it says the heading, never a number alone.
 */
export function headed(block, kept) {
  const sources = block.lecture.sources;
  const parts = block.entries.map(({ entry }, i) => ({ entry, key: sources[i].key, title: sources[i].title }));
  if (parts.length < 2 || parts.some(({ entry }) => !entry.heading)) return block;
  const headings = headingsOf(parts, kept);
  return {
    ...block,
    entries: block.entries.map((item, i) => (headings[i] === parts[i].title ? item : { ...item, label: headings[i], read: true })),
  };
}
