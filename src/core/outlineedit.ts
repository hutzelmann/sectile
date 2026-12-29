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

/** The heading the one at `at` lies under; undefined on the first level. */
function parentOf(entries: readonly OutlineEntry[], at: number): OutlineEntry | undefined {
  const { level } = entries[at];
  for (let above = at - 1; above >= 0; above--) if (entries[above].heading && entries[above].level < level) return entries[above];
  return undefined;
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
    // Beside its part it would take the chapters after it as its sections.
    if (parentOf(entries, at)?.part) return { why: 'A chapter is the first level in a part.' };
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
 * they move up one level. The chapters of a part stay chapters: they join the part before it,
 * and stand outside any where a chapter or nothing stands there. The last heading stays:
 * without any, a PDF has no sections.
 */
export function removeHeading(entries: readonly OutlineEntry[], at: number): Edited {
  if (!entries[at]?.heading) return { why: NO_HEADING };
  if (entries.filter((entry) => entry.heading).length === 1) return { why: 'The last heading stays. What takes all sections away stands below the table of contents.' };
  const end = endOf(entries, at);
  const pagesLevel = ownerLevel(entries, at) + 1;
  const before = headingBefore(entries, at);
  // The chapters of a part stay chapters: in the part before it, else outside any.
  const by = before < 0 || (entries[at].part && !entries[before].part) ? -1 : 0;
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

/** What a heading of a rank is called: 0 a part, 1 a chapter, and so on down. */
export const levelWord = (rank: number): string => ['Part', 'Chapter', 'Section', 'Subsection', 'Sub-subsection'][rank] ?? `Level ${rank} heading`;

/** A page as a place for a new heading. */
interface Place {
  /** Where the new entry goes: before the first entry of that page or a later one. */
  at: number;
  /** The headings the page lies under, the first level first; without those that begin at it. */
  open: OutlineEntry[];
  /** The headings that begin at the page. */
  begun: OutlineEntry[];
  /** How many of `open`, from the first, are parts. */
  parts: number;
  /** The same with the parts that begin at the page: a heading below them is counted from there. */
  ranked: number;
}

/** The headings that are open after these entries, the first level first. */
function openAfter(entries: readonly OutlineEntry[]): OutlineEntry[] {
  const open: OutlineEntry[] = [];
  for (const entry of entries) {
    open.length = Math.min(open.length, entry.level - 1);
    if (entry.heading) open.push(entry);
  }
  return open;
}

function placeOf(entries: readonly OutlineEntry[], page: number): Place {
  let at = entries.findIndex((entry) => entry.page >= page);
  if (at < 0) at = entries.length;
  const open = openAfter(entries.slice(0, at));
  let next = at;
  while (entries[next]?.page === page && entries[next].heading) next++;
  const begun = entries.slice(at, next);
  // The page's own entry, or the first heading that begins at it, says under what it lies.
  const here = begun[0] ?? (entries[next]?.page === page ? entries[next] : null);
  if (here) open.length = Math.min(open.length, here.level - 1);
  let parts = 0;
  while (open[parts]?.part) parts++;
  let ranked = parts;
  while (ranked === open.length + (ranked - parts) && begun[ranked - parts]?.part) ranked++;
  return { at, open, begun, parts, ranked };
}

/**
 * The list with a heading put in at `at`. The pages that follow at once lie below it, and so
 * does what follows up to the next heading of its level or above: what would skip a level
 * there moves up just as far as it must.
 */
function withHeading(entries: readonly OutlineEntry[], at: number, entry: OutlineEntry): OutlineEntry[] {
  const { level } = entry;
  const next = [...entries.slice(0, at), entry];
  let i = at;
  for (; i < entries.length && !entries[i].heading && entries[i].level >= level; i++) next.push({ ...entries[i], level: level + 1 });
  const open = [{ was: level, level }];
  for (; i < entries.length && entries[i].level > level; i++) {
    const each = entries[i];
    while (open[open.length - 1].was >= each.level) open.pop();
    const now = open[open.length - 1].level + 1;
    next.push({ ...each, level: now });
    if (each.heading) open.push({ was: each.level, level: now });
  }
  return [...next, ...entries.slice(i)];
}

/** The level "Section here" starts: that of the heading the page lies under; below it where the page stands before its first sub-heading or directly in a part. */
function usualLevel(entries: readonly OutlineEntry[], { at, open }: Place): number {
  const under = open.length;
  const following = entries.slice(at).find((entry) => entry.heading);
  const sub = under > 0 && (open[under - 1].part === true || (following !== undefined && following.level > under));
  return sub ? under + 1 : Math.max(1, under);
}

/**
 * Why no heading of a level can start at a place; null where it can. Where headings begin at
 * the page it can stand above the first of them, which it then takes, or directly below the
 * last, as its first sub-heading. `word` names a rank.
 */
function whyNoLevel({ open, begun, parts, ranked }: Place, level: number, word: (rank: number) => string): string | null {
  if (level <= parts) return `It would end the part “${open[parts - 1].title}”.`;
  const taken = begun.find((each) => each.level >= level);
  if (taken) return level < begun[0].level ? null : `“${taken.title}” begins at this page.`;
  if (level > open.length + begun.length + 1) return `No ${word(level - 1 - ranked).toLowerCase()} stands above this page.`;
  return level > DEEPEST_LEVEL ? `Headings go ${DEEPEST_LEVEL} levels deep.` : null;
}

/**
 * Starts a heading at a page, on `level`; without one on the level "Section here" takes: that
 * of the heading the page lies under, the first outside any, and one below where the page
 * stands before the first sub-heading of its heading (which so keeps the ones it has) or
 * directly in a part. The heading holds what follows up to the next heading of its level or
 * above. No level is skipped. Where a heading begins at the page, the new one stands above it
 * or is its first sub-heading; "Section here", without a level, starts none there.
 */
export function startHeading(entries: readonly OutlineEntry[], page: number, name: string, level?: number, word = levelWord): Edited {
  const title = cleanName(name);
  if (title === '') return { why: 'A heading needs a name.' };
  const place = placeOf(entries, page);
  if (level === undefined && place.begun.length > 0) return { why: 'A section begins here already.' };
  const on = level ?? usualLevel(entries, place);
  const why = whyNoLevel(place, on, word);
  if (why !== null) return { why };
  // Below the headings that begin at the page it follows them.
  const at = place.begun.length > 0 && on > place.begun[0].level ? place.at + place.begun.length : place.at;
  return { entries: withHeading(entries, at, { level: on, page, title, heading: true }), at };
}

/** Starts a section at a page, as "Section here" does (see {@link startHeading}). */
export const startSection = (entries: readonly OutlineEntry[], page: number, name: string): Edited => startHeading(entries, page, name);

/**
 * Starts a part at a page. It takes the chapters from there up to the next part; those before
 * it stay as they are, outside any part. In a chapter it ends that chapter, as a new chapter
 * would, and the pages up to the next chapter lie in the part; not where the chapter goes on
 * with a section, which would lose its chapter.
 */
export function startPart(entries: readonly OutlineEntry[], page: number, name: string): Edited {
  const title = cleanName(name);
  if (title === '') return { why: 'A heading needs a name.' };
  const { at, open, begun, parts } = placeOf(entries, page);
  if (begun[0]?.part) return { why: `The part “${begun[0].title}” begins at this page.` };
  // In a chapter: what follows the page there must be pages alone.
  const section = open.length > parts ? entries.slice(at).find((entry) => entry.heading || entry.level <= parts + 1) : undefined;
  if (section?.heading && section.level > parts + 1) return { why: `The chapter “${open[parts].title}” goes on with “${section.title}”: a part starts where a chapter starts.` };
  const part: OutlineEntry = { level: Math.max(1, parts), page, title, heading: true, part: true };
  // The pages up to the next heading lie in the part.
  let own = at;
  while (own < entries.length && !entries[own].heading && entries[own].level > parts) own++;
  // In a part its chapters lie one level down already; outside any they go there, up to the next part.
  const next = parts === 0 ? entries.findIndex((entry, i) => i >= own && entry.level === 1 && entry.part) : own;
  const end = next < 0 ? entries.length : next;
  if (entries.slice(own, end).some((entry) => entry.heading && entry.level >= DEEPEST_LEVEL)) return { why: `Headings go ${DEEPEST_LEVEL} levels deep.` };
  const pages = entries.slice(at, own).map((entry) => ({ ...entry, level: part.level + 1 }));
  return { entries: [...entries.slice(0, at), part, ...pages, ...shifted(entries, own, end, 1).slice(own)], at };
}

/** One of the levels a heading started at a page can have, and what starting it there gives. */
export interface LevelChoice {
  /** The level in the list; 0 for a part, which {@link startPart} starts. */
  level: number;
  /** What it is, counted from the part or the top it lies in: 0 a part, 1 a chapter. */
  rank: number;
  /** True for the level "Section here" takes. */
  usual: boolean;
  result: Edited;
}

/**
 * The levels to choose from at a page: a part, then every level below the parts the page lies
 * in or begins, down to one below the heading it lies under or begins and at least `least` of
 * them, each with its result or why it cannot be.
 */
export function levelChoices(entries: readonly OutlineEntry[], page: number, name: string, least = 3, word = levelWord): LevelChoice[] {
  const place = placeOf(entries, page);
  const { ranked, open, begun } = place;
  const usual = begun.length > 0 ? -1 : usualLevel(entries, place);
  const deepest = Math.min(DEEPEST_LEVEL, Math.max(ranked + least, open.length + begun.length + 1));
  const choices: LevelChoice[] = [{ level: 0, rank: 0, usual: false, result: startPart(entries, page, name) }];
  for (let level = ranked + 1; level <= deepest; level++) choices.push({ level, rank: level - ranked, usual: level === usual, result: startHeading(entries, page, name, level, word) });
  return choices;
}

/** What the heading at `at` holds, to say it before it is started: its last page, the heading it lies in, and the headings directly below it. */
export function reachOf(entries: readonly OutlineEntry[], at: number, pages: number): { last: number; under: string | null; over: string[] } {
  const { level, page } = entries[at];
  const end = endOf(entries, at);
  let above = at - 1;
  while (above >= 0 && !(entries[above].heading && entries[above].level < level)) above--;
  return {
    last: Math.max(page, (entries[end]?.page ?? pages) - 1),
    under: entries[above]?.title ?? null,
    over: entries.slice(at + 1, end).filter((entry) => entry.heading && entry.level === level + 1).map((entry) => entry.title),
  };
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
