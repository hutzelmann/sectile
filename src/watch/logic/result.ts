/**
 * The result of `difftych compare` (format version 1), read and turned into the flags of a
 * deck. difftych compares pages and counts them from 1; a slide is one or more pages, counted
 * from 0. Page labels play no part. Pure data in, pure data out.
 */
import type { SpotlightBox, SpotlightRegions, SpotlightSide } from './spotlight.js';
import type { ChangeStatus, DeckDiff, RemovedSlide } from './status.js';

/** Width and height of a page in points. */
type PageSize = readonly [number, number];

export interface DifftychPair {
  /** Page numbers from 1; null for a missing side. */
  before: number | null;
  after: number | null;
  /** `unchanged`, `shifted`, `changed`, `added` or `removed`. */
  status: string;
  moved: boolean;
  /** Only of a removed page: the later page it would follow, 0 for the start. */
  follows?: number;
  size: { before: PageSize | null; after: PageSize | null };
  notes: DifftychNote[];
  /** Where something changed or only shifted on either page. */
  regions: { before: DifftychRegion[]; after: DifftychRegion[] };
  /** Per side, whether difftych dims the page (`dimmed`) or why not; absent for a missing side. */
  light: { before: string | null; after: string | null };
}

interface DifftychNote {
  code: string;
  text: string;
  /** Of `moved-to-page`: the pages, from 1, that content went to (`before`) and came from (`after`). */
  other_pages?: { before: number[]; after: number[] };
}

interface DifftychRegion {
  box: SpotlightBox;
  /** `changed` or `shifted`. */
  level: string;
}

export interface DifftychResult {
  before: { sha256: string; pages: number };
  after: { sha256: string; pages: number };
  /** Pages with nothing to say: `count` pairs in a row from the pages `before` and `after`. */
  unchanged: { before: number; after: number; count: number }[];
  /** All other pairs; the first that names a page is its best one. */
  pages: DifftychPair[];
}

type Raw = Record<string, unknown>;

const isObject = (value: unknown): value is Raw => typeof value === 'object' && value !== null && !Array.isArray(value);
const isCount = (value: unknown, least: number): value is number => Number.isInteger(value) && (value as number) >= least;
const isPage = (value: unknown): value is number | null => value === null || isCount(value, 1);

function fileOf(value: unknown): DifftychResult['before'] | null {
  return isObject(value) && typeof value.sha256 === 'string' && isCount(value.pages, 1) ? { sha256: value.sha256, pages: value.pages } : null;
}

function runOf(value: unknown): DifftychResult['unchanged'][number] | null {
  if (!isObject(value) || !isCount(value.before, 1) || !isCount(value.after, 1) || !isCount(value.count, 1)) return null;
  return { before: value.before, after: value.after, count: value.count };
}

const numbers = (value: unknown, count: number): value is number[] =>
  Array.isArray(value) && value.length === count && value.every((n) => Number.isFinite(n));

/** What of a list can be read; the rest is ignored. */
const known = <T>(value: unknown, read: (entry: Raw) => T | null): T[] =>
  (Array.isArray(value) ? value : []).flatMap((entry) => {
    const found = isObject(entry) ? read(entry) : null;
    return found === null ? [] : [found];
  });

const regionOf = ({ box, level }: Raw): DifftychRegion | null =>
  numbers(box, 4) && typeof level === 'string' ? { box: box as unknown as SpotlightBox, level } : null;

const pageList = (value: unknown): number[] => (Array.isArray(value) ? value.filter((page) => isCount(page, 1)) : []);

function noteOf({ code, text, other_pages: other }: Raw): DifftychNote | null {
  if (typeof code !== 'string' || typeof text !== 'string') return null;
  return isObject(other) ? { code, text, other_pages: { before: pageList(other.before), after: pageList(other.after) } } : { code, text };
}

const sizeOf = (value: unknown): PageSize | null => (numbers(value, 2) ? [value[0], value[1]] : null);

/** What the lightbox needs of a pair; all of it may be missing. */
function lookOf(value: Raw): Pick<DifftychPair, 'size' | 'notes' | 'regions' | 'light'> {
  const size = isObject(value.size) ? value.size : {};
  const regions = isObject(value.regions) ? value.regions : {};
  const light = isObject(value.light) ? value.light : {};
  const lightOn = (side: unknown): string | null => (typeof side === 'string' ? side : null);
  return {
    light: { before: lightOn(light.before), after: lightOn(light.after) },
    size: { before: sizeOf(size.before), after: sizeOf(size.after) },
    notes: known(value.notes, noteOf),
    regions: { before: known(regions.before, regionOf), after: known(regions.after, regionOf) },
  };
}

function pairOf(value: unknown): DifftychPair | null {
  if (!isObject(value) || !isPage(value.before) || !isPage(value.after) || typeof value.status !== 'string') return null;
  const pair: DifftychPair = { before: value.before, after: value.after, status: value.status, moved: value.moved === true, ...lookOf(value) };
  if (isCount(value.follows, 0)) pair.follows = value.follows;
  return pair;
}

/** Each entry read, or null when one of them cannot be. */
function listOf<T>(value: unknown, read: (entry: unknown) => T | null): T[] | null {
  if (!Array.isArray(value)) return null;
  const list = value.map(read);
  return list.includes(null) ? null : (list as T[]);
}

/** The result of difftych, or null when it is not one of format version 1. */
export function readResult(value: unknown): DifftychResult | null {
  if (!isObject(value) || value.format !== 'difftych-result' || value.version !== 1) return null;
  const before = fileOf(value.before);
  const after = fileOf(value.after);
  const unchanged = listOf(value.unchanged, runOf);
  const pages = listOf(value.pages, pairOf);
  return before && after && unchanged && pages ? { before, after, unchanged, pages } : null;
}

/** What is known of one page of one version: its best partner in the other. */
interface Page {
  /** Index from 0 of the partner; -1 without one. */
  partner: number;
  status: string;
  moved: boolean;
  follows: number;
  /** The pair that says so; none for a page with nothing to say. */
  pair: DifftychPair | null;
}

/** The best partner of every page of both versions, by index from 0. */
function pagesOf(result: DifftychResult): { before: (Page | undefined)[]; after: (Page | undefined)[] } {
  const before: (Page | undefined)[] = [];
  const after: (Page | undefined)[] = [];
  type Entry = Pick<DifftychPair, 'status' | 'moved' | 'follows'>;
  const enter = (side: (Page | undefined)[], page: number | null, partner: number | null, of: Entry, pair: DifftychPair | null): void => {
    if (page === null || side[page - 1]) return;
    side[page - 1] = { partner: partner === null ? -1 : partner - 1, status: of.status, moved: of.moved, follows: of.follows ?? 0, pair };
  };
  const same = { status: 'unchanged', moved: false };
  for (const run of result.unchanged) {
    for (let i = 0; i < run.count; i++) {
      enter(before, run.before + i, run.after + i, same, null);
      enter(after, run.after + i, run.before + i, same, null);
    }
  }
  for (const pair of result.pages) {
    enter(before, pair.before, pair.after, pair, pair);
    enter(after, pair.after, pair.before, pair, pair);
  }
  return { before, after };
}

type Frames = readonly { pages: readonly number[] }[];

const countOf = (frames: Frames): number => frames.reduce((n, frame) => n + frame.pages.length, 0);

/** The index of the frame that holds each page. */
function frameOfPages(frames: Frames): number[] {
  const frameOf: number[] = [];
  frames.forEach((frame, i) => { for (const page of frame.pages) frameOf[page] = i; });
  return frameOf;
}

/**
 * The flags of the slides of the later version (`frames`) against the earlier one
 * (`baseFrames`). Null when the result is of files with other page counts.
 */
export function flagsOf(result: DifftychResult, frames: Frames, baseFrames: Frames): DeckDiff | null {
  if (countOf(frames) !== result.after.pages || countOf(baseFrames) !== result.before.pages) return null;
  const pages = pagesOf(result);
  const baseFrameOf = frameOfPages(baseFrames);
  const frameOf = frameOfPages(frames);
  const isRemoved = (page: number): boolean => pages.before[page]?.status === 'removed';

  const status: ChangeStatus[] = [];
  const baseOf: number[] = [];
  for (const frame of frames) {
    const own = frame.pages.map((page) => pages.after[page]);
    const last = own.findLast((page) => page !== undefined && page.partner >= 0);
    const base = last ? baseFrameOf[last.partner] ?? -1 : -1;
    baseOf.push(base);
    if (!last || base < 0) status.push('added');
    else if (own.some((page) => page?.status === 'changed' || page?.status === 'added') || baseFrames[base].pages.some(isRemoved)) {
      status.push('changed');
    } else status.push(last.moved ? 'moved' : 'same');
  }

  const removed: RemovedSlide[] = [];
  baseFrames.forEach((frame, base) => {
    if (!frame.pages.every(isRemoved)) return;
    const follows = pages.before[frame.pages[0]]!.follows;
    removed.push({ base, after: follows > 0 ? frameOf[follows - 1] ?? -1 : -1 });
  });
  return { status, baseOf, removed };
}

/** Notes that say what was rightly left unmarked, and are not shown. */
const UNTOLD = new Set(['reference-resolved', 'small-shift']);

/** Content that went or came is told apart, by its pages: the text of difftych counts them its own way. */
const MOVED = 'moved-to-page';

/** The text of a note without the numbers difftych lists, so that notes of one kind read alike. */
function wordsOf({ code, text }: DifftychNote): string {
  if (code === 'renumbered') return 'renumbered';
  return code === 'frame-grown' ? text.split(':')[0] : text;
}

/** The notes of a pair as they are shown, each once. */
function remarks(notes: readonly DifftychNote[]): string[] {
  return [...new Set(notes.filter((note) => note.code !== MOVED && !UNTOLD.has(note.code)).map(wordsOf))];
}

/** Pages, from 0, of the other version: where content of a page went to and came from. */
export interface Moved {
  /** Pages of the later version. */
  to: number[];
  /** Pages of the earlier version. */
  from: number[];
}

/** Null without such a note; both lists are empty when it does not name its pages. */
function movedOf(notes: readonly DifftychNote[]): Moved | null {
  const found = notes.filter((note) => note.code === MOVED);
  if (found.length === 0) return null;
  const pages = (side: 'before' | 'after') => found.flatMap((note) => note.other_pages?.[side] ?? []).map((page) => page - 1);
  return { to: pages('before'), from: pages('after') };
}

const boxesOf = (regions: readonly DifftychRegion[], level: string): SpotlightBox[] =>
  regions.filter((region) => region.level === level).map((region) => region.box);

/** What the lightbox shows of one page of the later version against its partner. */
export interface Light {
  /** The page of the earlier version, from 0; -1 when the page is new. */
  basePage: number;
  /** What to light, with the sizes the boxes belong to; null where there is nothing to say. */
  spot: { regions: SpotlightRegions; before: PageSize; after: PageSize; moved: Moved | null } | null;
}

/** For page `page` (from 0) of the later version. */
export function lightOf(result: DifftychResult, page: number): Light {
  const found = pagesOf(result).after[page];
  const pair = found?.pair;
  const { before: then, after: now } = pair?.size ?? { before: null, after: null };
  if (!pair || !then || !now) return { basePage: found?.partner ?? -1, spot: null };
  const bright = { before: boxesOf(pair.regions.before, 'changed'), after: boxesOf(pair.regions.after, 'changed') };
  const notes = remarks(pair.notes);
  const side = (of: 'before' | 'after'): SpotlightSide =>
    ({ boxes: bright[of], moved: boxesOf(pair.regions[of], 'shifted'), notes, whole: pair.light[of] !== 'dimmed' });
  const regions = { before: side('before'), after: side('after') };
  return { basePage: found!.partner, spot: { regions, before: then, after: now, moved: movedOf(pair.notes) } };
}
