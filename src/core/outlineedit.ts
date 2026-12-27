/**
 * The headings of one PDF as a list to work on, and the changes a reader makes to it: rename a
 * heading, move it one level, remove it, start a section at a page.
 *
 * The list is what a sections file holds line by line: entries in reading order, each on a
 * level. It is made from the model the reader sees, so what is changed is what is shown,
 * whatever gave it. Every change returns a valid list or says why it cannot be done.
 */
import { headingPath, type DocumentModel, type Heading, type RawOutlineItem } from './model.js';

export interface OutlineEntry {
  /** From 1. An entry lies under the nearest heading before it that is on a lower level. */
  level: number;
  /** The page it points at, in the PDF, from 0. */
  page: number;
  /** A heading has one; a page may have none. */
  title: string;
  /** False: a page, which only says what it is called and under which heading it lies. */
  heading: boolean;
  /**
   * A heading that wraps chapters, as the model shows it. The outline of a list says so of every
   * heading: no name a reader types makes a part or unmakes one.
   */
  part?: true;
}

/** A changed list and the entry the change was about, or why nothing was changed. */
export type Edited = { entries: OutlineEntry[]; at: number } | { why: string };

/** Headings go this deep at most. */
export const DEEPEST_LEVEL = 6;

const NO_HEADING = 'This is no heading.';

/** The level of the heading that a page put before entry `at` would lie under; 0 outside any. */
function ownerLevel(entries: readonly OutlineEntry[], at: number): number {
  const before = entries[at - 1];
  if (!before) return 0;
  return before.heading ? before.level : before.level - 1;
}

/**
 * The entries of a model of one PDF, and which entry each of its headings is. Where the pages
 * have titles from bookmarks every page gets an entry, so that the titles stay titles; else a
 * page gets one only where the pages from there on lie under another heading than the list says.
 */
export function entriesOf(model: DocumentModel): { entries: OutlineEntry[]; ofHeading: Map<number, number> } {
  const entries: OutlineEntry[] = [];
  const ofHeading = new Map<number, number>();
  const titled = model.leafBookmarks === 'title' && model.frames.some((frame) => frame.title !== null);
  const last = Math.max(0, model.numPages - 1);
  for (const item of model.flow) {
    if (item.kind === 'heading') {
      const { heading } = item;
      ofHeading.set(heading.id, entries.length);
      entries.push({ level: heading.level, page: model.frames[heading.frameIndex]?.pages[0] ?? last, title: heading.title, heading: true, ...(heading.rank === 0 ? { part: true as const } : {}) });
      continue;
    }
    const { frame } = item;
    const level = (frame.heading?.level ?? 0) + 1;
    if (!titled && ownerLevel(entries, entries.length) === level - 1) continue;
    entries.push({ level, page: frame.pages[0], title: titled ? frame.title ?? '' : '', heading: false });
  }
  return { entries, ofHeading };
}

/**
 * The outline of a list. Every heading is marked as one and has an entry below it, a bare page
 * where it had none: so it is read as a heading whatever is decided about entries without
 * children, in a model and in a sections file.
 */
export function outlineOfEntries(entries: readonly OutlineEntry[]): RawOutlineItem[] {
  const root: RawOutlineItem[] = [];
  const open: { level: number; item: RawOutlineItem }[] = [];
  const headings: RawOutlineItem[] = [];
  for (const { level, page, title, heading, part = false } of entries) {
    while (open.length > 0 && open[open.length - 1].level >= level) open.pop();
    const item: RawOutlineItem = heading ? { title, page, children: [], branch: true, part } : { title, page, children: [] };
    (open.length > 0 ? open[open.length - 1].item.children : root).push(item);
    if (!heading) continue;
    open.push({ level, item });
    headings.push(item);
  }
  for (const item of headings) if (item.children.length === 0) item.children.push({ title: '', page: item.page, children: [] });
  return root;
}

/** What is wrong with a list, or null: levels that skip one, an entry below a page, pages that go back, a heading without a name. */
export function entriesProblem(entries: readonly OutlineEntry[], pages: number): string | null {
  const open: number[] = [];
  let before = 0;
  for (const [at, { level, page, title, heading }] of entries.entries()) {
    const line = `Entry ${at + 1}`;
    while (open.length > 0 && open[open.length - 1] >= level) open.pop();
    if (level !== (open[open.length - 1] ?? 0) + 1) return `${line}: level ${level} does not follow the heading above it.`;
    if (!Number.isInteger(page) || page < 0 || page >= pages) return `${line}: page ${page + 1}, but the PDF has ${pages} pages.`;
    if (page < before) return `${line}: page ${page + 1} comes after page ${before + 1}.`;
    if (heading && title.trim() === '') return `${line}: a heading needs a name.`;
    if (heading && level > DEEPEST_LEVEL) return `${line}: headings go ${DEEPEST_LEVEL} levels deep.`;
    before = page;
    if (heading) open.push(level);
  }
  return null;
}

/** A name as it is kept: one line, without space around it. */
export const cleanName = (name: string): string => name.replace(/\s+/g, ' ').trim();

/** The list with a heading called anew; null where the name is empty or the one it has. */
export function renameEntry(entries: readonly OutlineEntry[], at: number, name: string): OutlineEntry[] | null {
  const title = cleanName(name);
  if (!entries[at]?.heading || title === '' || title === entries[at].title) return null;
  return entries.map((entry, i) => (i === at ? { ...entry, title } : entry));
}

/** The index after the last entry below the heading at `at`. */
function endOf(entries: readonly OutlineEntry[], at: number): number {
  let end = at + 1;
  while (end < entries.length && entries[end].level > entries[at].level) end++;
  return end;
}

/** The heading before the one at `at` on its level and under the same heading; -1 where none stands there. */
function headingBefore(entries: readonly OutlineEntry[], at: number): number {
  const { level } = entries[at];
  let before = at - 1;
  while (before >= 0 && entries[before].level > level) before--;
  return before >= 0 && entries[before].level === level && entries[before].heading ? before : -1;
}

const shifted = (entries: readonly OutlineEntry[], from: number, to: number, by: number): OutlineEntry[] =>
  entries.map((entry, i) => (i >= from && i < to ? { ...entry, level: entry.level + by } : entry));

/**
 * Moves a heading one level up (-1) or down (1) with everything below it. Down, it goes below
 * the heading before it on its level. Up, it stands beside the heading it was under, and what
 * followed it there lies below it. A heading that is moved is no part.
 */
export function shiftLevel(entries: readonly OutlineEntry[], at: number, by: -1 | 1): Edited {
  const entry = entries[at];
  if (!entry?.heading) return { why: NO_HEADING };
  const end = endOf(entries, at);
  const moved = (levels: number) => shifted(entries, at, end, levels).map((each, i) => (i === at ? { ...each, part: undefined } : each));
  if (by === -1) {
    if (entry.level === 1) return { why: 'It stands on the first level.' };
    return { entries: moved(-1), at };
  }
  if (headingBefore(entries, at) < 0) return { why: 'No heading stands before it on this level.' };
  const deepest = Math.max(...entries.slice(at, end).filter((each) => each.heading).map((each) => each.level));
  if (deepest >= DEEPEST_LEVEL) return { why: `Headings go ${DEEPEST_LEVEL} levels deep.` };
  return { entries: moved(1), at };
}

/**
 * Takes a heading away and keeps what it held. Its pages join what stands before them; the
 * headings below it go below the heading before it on its level, and where none stands there
 * they move up one level. The last heading stays: without any, a PDF has no sections.
 */
export function removeHeading(entries: readonly OutlineEntry[], at: number): Edited {
  if (!entries[at]?.heading) return { why: NO_HEADING };
  if (entries.filter((entry) => entry.heading).length === 1) return { why: 'The last heading stays. What takes all sections away stands below the table of contents.' };
  const end = endOf(entries, at);
  const pagesLevel = ownerLevel(entries, at) + 1;
  const by = headingBefore(entries, at) < 0 ? -1 : 0;
  let own = at + 1;
  while (own < end && !entries[own].heading) own++;
  const next = entries.flatMap((entry, i) => {
    if (i === at) return [];
    if (i > at && i < own) return [{ ...entry, level: pagesLevel }];
    return [i >= own && i < end ? { ...entry, level: entry.level + by } : entry];
  });
  return { entries: next, at: Math.max(0, at - 1) };
}

/** Whether a section can be started at a page: no heading begins there. */
export const canStart = (entries: readonly OutlineEntry[], page: number): boolean =>
  !entries.some((entry) => entry.heading && entry.page === page);

/**
 * Starts a section at a page: a heading on the level of the heading the page lies under, the
 * first level outside any. It holds the pages from there to the next heading of its level or
 * above. Where the page stands before the first sub-heading of its heading, it becomes a
 * sub-heading too, so the heading keeps the ones it has.
 */
export function startSection(entries: readonly OutlineEntry[], page: number, name: string): Edited {
  const title = cleanName(name);
  if (title === '') return { why: 'A heading needs a name.' };
  if (!canStart(entries, page)) return { why: 'A section begins here already.' };
  let at = entries.findIndex((entry) => entry.page >= page);
  if (at < 0) at = entries.length;
  const here = entries[at]?.page === page ? entries[at] : null;
  const under = here ? here.level - 1 : ownerLevel(entries, at);
  const following = entries.slice(at).find((entry) => entry.heading);
  const sub = under > 0 && following !== undefined && following.level > under;
  const level = sub ? under + 1 : Math.max(1, under);
  const next = [...entries.slice(0, at), { level, page, title, heading: true }, ...entries.slice(at)];
  if (under > 0 && !sub) return { entries: next, at };
  // Outside any heading, or before the first sub-heading: the pages up to the next heading lie below the new one.
  let end = at + 1;
  while (end < next.length && !next[end].heading) end++;
  return { entries: shifted(next, at + 1, end, 1), at };
}

/**
 * The one heading of the first level that holds all of the PDF but leading pages; -1 where
 * there is none. In an overview of several PDFs the PDF may take its name.
 */
export function loneTop(entries: readonly OutlineEntry[]): number {
  const top = entries.findIndex((entry) => entry.heading && entry.level === 1);
  return top >= 0 && entries.slice(top + 1).every((entry) => entry.level > 1) ? top : -1;
}

/** The headings of one PDF in an overview of several, by the headings of that PDF shown alone. */
export interface OwnHeadings {
  /** The heading every PDF of an overview has. */
  top: Heading;
  /** True where that heading is also the one top heading of the PDF itself. */
  merged: boolean;
  /** The id of a heading of the overview to the id of the same heading of the PDF alone. */
  own: Map<number, number>;
}

/**
 * Which heading of an overview is which heading of one of its PDFs, read alone as `alone`;
 * null where they cannot be matched.
 */
export function ownHeadings(deck: DocumentModel, source: number, alone: DocumentModel): OwnHeadings | null {
  const first = deck.frames.find((frame) => frame.source === source);
  const top = first ? headingPath(first.heading)[0] : undefined;
  if (!top) return null;
  const below = deck.headings.filter((heading) => heading !== top && headingPath(heading)[0] === top);
  const merged = below.length === alone.headings.length - 1;
  if (!merged && below.length !== alone.headings.length) return null;
  const own = new Map(below.map((heading, i) => [heading.id, alone.headings[merged ? i + 1 : i].id]));
  if (merged) own.set(top.id, alone.headings[0].id);
  return { top, merged, own };
}
