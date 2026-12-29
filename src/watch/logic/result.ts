/**
 * The result of `difftych compare` (format version 1), read and turned into the flags of a
 * deck. difftych compares pages and counts them from 1; a slide is one or more pages, counted
 * from 0. Page labels play no part. Pure data in, pure data out.
 */
import type { ChangeStatus, DeckDiff, RemovedSlide } from './status.js';

export interface DifftychPair {
  /** Page numbers from 1; null for a missing side. */
  before: number | null;
  after: number | null;
  /** `unchanged`, `shifted`, `changed`, `added` or `removed`. */
  status: string;
  moved: boolean;
  /** Only of a removed page: the later page it would follow, 0 for the start. */
  follows?: number;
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

function pairOf(value: unknown): DifftychPair | null {
  if (!isObject(value) || !isPage(value.before) || !isPage(value.after) || typeof value.status !== 'string') return null;
  const pair: DifftychPair = { before: value.before, after: value.after, status: value.status, moved: value.moved === true };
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
}

/** The best partner of every page of both versions, by index from 0. */
function pagesOf(result: DifftychResult): { before: (Page | undefined)[]; after: (Page | undefined)[] } {
  const before: (Page | undefined)[] = [];
  const after: (Page | undefined)[] = [];
  const enter = (side: (Page | undefined)[], page: number | null, partner: number | null, pair: DifftychPair): void => {
    if (page === null || side[page - 1]) return;
    side[page - 1] = { partner: partner === null ? -1 : partner - 1, status: pair.status, moved: pair.moved, follows: pair.follows ?? 0 };
  };
  for (const run of result.unchanged) {
    for (let i = 0; i < run.count; i++) {
      const pair = { before: run.before + i, after: run.after + i, status: 'unchanged', moved: false };
      enter(before, pair.before, pair.after, pair);
      enter(after, pair.after, pair.before, pair);
    }
  }
  for (const pair of result.pages) {
    enter(before, pair.before, pair.after, pair);
    enter(after, pair.after, pair.before, pair);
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
