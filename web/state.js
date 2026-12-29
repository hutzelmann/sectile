// What the page knows of the PDFs it was given: in memory only, gone with the page.
import { groupTitle } from './sectile.js';
import { lecturesOf, memberTitle, stemOf } from './collection.js';
import { headed, ownSections } from './headings.js';

/** @typedef {{ id: number, file: File, name: string, size: number, modified: number,
 *   key: string | null, url: string | null, pages: number | null,
 *   cover: HTMLCanvasElement | null, heading: object | null, probed: boolean, done: Promise<void>, settle: () => void,
 *   problem: null | 'password' | 'damaged' | 'unreadable', place: object | null,
 *   stored?: number }} Entry: `stored` is its number in the browser's storage, where it is kept there */
export const state = {
  entries: [], open: null, view: 'empty', refused: [], removed: [], sections: new Map(),
  // The last sections file that speaks of several PDFs.
  lectureFile: null,
  // The groups the visitor arranged: { key, title, typed, members: [{ id, title }] }. One may hold no PDF yet.
  pinned: [],
  // A prompt was copied and its answer has not come.
  asked: false,
  // An answer said that no PDFs belong together: the highest id a PDF had then. Null before any did.
  alone: null,
  // The work of the reader that only a saved file keeps (sections added, names, groups, order):
  // which state of it this is, and which was saved last. 0 is the list as the PDFs alone give it.
  work: 0, saved: 0,
};

/**
 * What "Keep on this device" (keeping.js) tells the rest of the page, which works the same
 * without it: `changed` is called when the list or the view changed; `also` adds to the words
 * about a removal; `safe`: everything is kept, so that leaving loses nothing; `behind`: a
 * change could not be kept.
 */
export const keepHooks = { changed: () => {}, also: () => '', safe: () => false, behind: () => false };

let works = 0;
/** The reader changed what a saved file keeps: a state of the work that was never there before. */
/** Work was done that only a saved file keeps: "Save" and the way to it show that, wherever it was done. */
export const touch = () => {
  state.work = ++works;
  globalThis.document?.dispatchEvent(new CustomEvent('sectile-work'));
};

export const urlOf = (entry) => (entry.url ??= URL.createObjectURL(entry.file));

export const entryById = (id) => state.entries.find((entry) => entry.id === id);
export const canOpen = (entry) => entry !== undefined && entry.problem === null;

const read = new Map();
/** The title the PDFs of a group give it themselves; read once for the same PDFs in the same order. */
function titleRead(block, common) {
  const id = JSON.stringify([block.entries.map(({ entry }) => [entry.id, entry.probed]), common]);
  if (!read.has(id)) {
    read.set(id, groupTitle(block.entries.map(({ entry }) => ({
      name: entry.name, metaTitle: entry.heading?.raw.title ?? null, firstTitle: entry.heading?.firstTitle ?? null, lines: entry.heading?.lines ?? [],
    })), common)?.title ?? null);
  }
  return read.get(id);
}

/**
 * What a group is called: what the visitor typed, else what a sections file says, else what its
 * PDFs say themselves, else what their names share; failing all, or where a group above (`taken`)
 * has that made-up name, the count of its PDFs, or the name of its one PDF. One that holds no PDF
 * yet is a new group.
 */
function nameOf(block, taken) {
  const { lecture } = block;
  const own = lecture.by === 'own' ? state.pinned.find((group) => group.key === lecture.key) : null;
  if (lecture.title && (own?.typed || own?.said || lecture.by === 'sections')) return lecture.title;
  if (block.entries.length === 0) return lecture.title ?? NEW_GROUP;
  const read = titleRead(block, lecture.title);
  return (taken.includes(read) ? null : read)
    ?? (block.entries.length === 1 ? lecture.sources[0].title ?? memberTitle(lecture.sources[0].name) : `${block.entries.length} PDFs`);
}

/** What a group is called before it has a name or a PDF. */
export const NEW_GROUP = 'New group';

/**
 * The blocks of the list in order, groups and the other PDFs on their shelves, each with its
 * name and its entries. `empty`: also the groups that hold no PDF yet, which only the list shows.
 */
export function blocks(empty = false) {
  const kept = (entry) => state.sections.get(stemOf(entry.name));
  const titles = new Map(state.entries.flatMap((entry) => (kept(entry)?.title ? [[entry.name, kept(entry).title]] : [])));
  // What a PDF is, where a sections file says so: shown on its card. `sectioned`: it shows sections
  // that are not in it; `changed`: in the place of sections of its own.
  const kinds = (block) => ({ ...block, entries: block.entries.map((item) => {
    const sectioned = (kept(item.entry)?.lines.length ?? 0) > 0;
    return { ...item, kind: kept(item.entry)?.kind ?? null, sectioned, changed: sectioned && item.entry.probed && ownSections(item.entry) };
  }) });
  // The names of the groups above: one that nobody gave is not given to a second group.
  const taken = [];
  const named = (block) => taken[taken.push(nameOf(block, taken)) - 1];
  const all = lecturesOf(state.entries, { sections: state.lectureFile, pinned: state.pinned, titles }).map((block) => {
    if (block.kind === 'lecture') return kinds({ ...headed(block, state.sections), key: block.lecture.key, name: named(block) });
    // What the names would make a group is shown as that group would be: its cards, and its name.
    if (!block.key?.startsWith('suggested:')) return kinds(block);
    const whole = headed({ ...block, lecture: block.suggests }, state.sections);
    return kinds({ ...block, entries: whole.entries, name: nameOf(whole, taken) });
  });
  return empty ? all : all.filter((block) => block.kind !== 'lecture' || block.entries.length > 0);
}

/** The group of this key, where it holds a PDF: it can be opened as one overview. */
export const lectureByKey = (key) => blocks().find((block) => block.kind === 'lecture' && block.key === key);
