/**
 * Document model: frames, their overlay steps and the heading tree.
 * Pure data in, pure data out. Nothing here touches the DOM or PDF.js.
 */

import { parseTagRecord, type Tag } from './tags.js';

/** One outline entry as read from the PDF. `page` is 0-based, or null when unresolved. */
export interface RawOutlineItem {
  title: string;
  page: number | null;
  children: RawOutlineItem[];
  /**
   * True when the entry has children in the PDF even if `children` is empty here, as in an
   * outline that is only partly read (see {@link outlinePrefix}).
   */
  branch?: boolean;
}

/** What the model needs from a PDF. */
export interface RawDocument {
  numPages: number;
  /** One label per page, or null when the PDF has no page labels. */
  labels: readonly string[] | null;
  outline: readonly RawOutlineItem[];
  title: string | null;
  /**
   * The custom document information entry `SectileTags` as written in the PDF: a JSON string,
   * or null (or missing) when the PDF has none. See `tags.ts`.
   */
  tagRecord?: string | null;
}

/**
 * What bookmarks without children are: the `title` of the slide they point at (a slide deck),
 * a `heading` over the pages up to the next bookmark (long sections), or a `part` of the page
 * they point at, where several share a page (an exercise sheet).
 */
export type LeafBookmarks = 'auto' | 'title' | 'heading' | 'part';

export interface ModelSettings {
  leafBookmarks?: LeafBookmarks;
}

/** A slide: one or more consecutive pages that share a page label. */
export interface Frame {
  index: number;
  /** PDF page label. This is the name of the slide everywhere. */
  label: string;
  /** 0-based page indices of the overlay steps, in order. */
  pages: number[];
  title: string | null;
  /**
   * Titles of the leaf bookmarks that point at this frame, in order, unless they are headings.
   * With `part` they name what is on the page, and `title` joins them.
   */
  parts: string[];
  /** The heading this frame is listed under, or null for the leading group. */
  heading: Heading | null;
  /** Keys of the frame's tags, in the order of {@link DocumentModel.tags}; empty without tags. */
  tags: string[];
}

export interface Heading {
  id: number;
  /** Outline depth, starting at 1. */
  level: number;
  /**
   * What the heading is: 0 a part, 1 a chapter, 2 a section, 3 and more a subsection. Equals
   * `level` in a deck without parts (see {@link isPart}).
   */
  rank: number;
  title: string;
  parent: Heading | null;
  children: Heading[];
  /** Index of the frame this heading points at; the heading is shown before that frame. */
  frameIndex: number;
  /** Frames listed directly under this heading, in order. */
  frames: Frame[];
}

export type FlowItem =
  | { kind: 'heading'; heading: Heading }
  | { kind: 'frame'; frame: Frame };

export interface DocumentModel {
  title: string | null;
  numPages: number;
  frames: Frame[];
  /** All headings in document order. */
  headings: Heading[];
  roots: Heading[];
  /** The headings of rank 1, in reading order. They take the chapter colours. */
  chapters: Heading[];
  /** True when the outline holds a part (a heading of rank 0). */
  parts: boolean;
  /** Headings and frames in reading order. */
  flow: FlowItem[];
  /** The mode that was applied; `auto` is resolved to one of the two. */
  leafBookmarks: 'title' | 'heading' | 'part';
  /** Frame index for each page. */
  frameOfPage: number[];
  /** The tags the deck's frames carry, in the order of the tag record; empty without one. */
  tags: Tag[];
}

/** Leaf bookmarks per frame at or below which `auto` treats leaves as frame titles. */
export const AUTO_TITLE_MAX_RATIO = 1.5;
/** Leaf bookmarks per frame below which `auto` treats leaves as headings of longer sections. */
export const AUTO_TITLE_MIN_RATIO = 0.5;

function groupFrames(raw: RawDocument): { frames: Frame[]; frameOfPage: number[] } {
  const frames: Frame[] = [];
  const frameOfPage: number[] = [];
  const usable = raw.labels !== null && raw.labels.length === raw.numPages;
  for (let page = 0; page < raw.numPages; page++) {
    const given = usable ? raw.labels![page] : '';
    const label = given !== '' && given !== undefined ? given : String(page + 1);
    const last = frames[frames.length - 1];
    // Pages without a label of their own never merge.
    if (last && given !== '' && last.label === label) {
      last.pages.push(page);
    } else {
      frames.push({ index: frames.length, label, pages: [page], title: null, parts: [], heading: null, tags: [] });
    }
    frameOfPage.push(frames.length - 1);
  }
  return { frames, frameOfPage };
}

function countLeaves(items: readonly RawOutlineItem[]): number {
  let n = 0;
  for (const item of items) n += item.children.length ? countLeaves(item.children) : item.branch ? 0 : 1;
  return n;
}

export function resolveLeafMode(
  raw: RawDocument, frameCount: number, setting: LeafBookmarks,
): 'title' | 'heading' | 'part' {
  if (setting !== 'auto') return setting;
  if (frameCount === 0) return 'heading';
  const ratio = countLeaves(raw.outline) / frameCount;
  if (ratio < AUTO_TITLE_MIN_RATIO) return 'heading';
  // More leaves than frames: several share a page. As headings all but the last of a page
  // would stand over nothing.
  return ratio <= AUTO_TITLE_MAX_RATIO ? 'title' : 'part';
}

/** Joins the parts of a page into its title. */
export const PART_SEPARATOR = ' · ';

export function buildModel(raw: RawDocument, settings: ModelSettings = {}): DocumentModel {
  const { frames, frameOfPage } = groupFrames(raw);
  const leafMode = resolveLeafMode(raw, frames.length, settings.leafBookmarks ?? 'auto');

  const headings: Heading[] = [];
  const roots: Heading[] = [];
  // Events in outline order. Each sets the heading under which following frames are listed.
  const events: { frameIndex: number; owner: Heading | null }[] = [];
  let position = 0;

  const walk = (items: readonly RawOutlineItem[], parent: Heading | null, level: number) => {
    for (const item of items) {
      const resolved = item.page !== null && item.page >= 0 && item.page < raw.numPages;
      if (resolved) {
        // An outline that jumps backwards keeps its place in reading order.
        position = Math.max(position, frameOfPage[item.page!]);
      }
      const isLeaf = item.children.length === 0 && item.branch !== true;
      if (isLeaf && leafMode !== 'heading') {
        // A bookmark that points nowhere (a web link, a broken target) names no slide.
        if (!resolved) continue;
        const frame = frames[position];
        if (frame) {
          frame.parts.push(item.title);
          if (leafMode === 'part') frame.title = frame.parts.join(PART_SEPARATOR);
          else if (frame.title === null) frame.title = item.title;
        }
        events.push({ frameIndex: position, owner: parent });
        continue;
      }
      const heading: Heading = {
        id: headings.length, level, rank: level, title: item.title, parent, children: [], frameIndex: position, frames: [],
      };
      headings.push(heading);
      (parent ? parent.children : roots).push(heading);
      events.push({ frameIndex: position, owner: heading });
      walk(item.children, heading, level + 1);
    }
  };
  walk(raw.outline, null, 1);
  // Headings come parents first, so a parent's rank is known before its children's.
  for (const heading of headings) {
    const parent = heading.parent;
    heading.rank = isPart(heading) && (!parent || parent.rank === 0) ? 0
      : !parent || parent.rank === 0 ? 1 : parent.rank + 1;
  }
  const chapters = headings.filter((heading) => heading.rank === 1);
  const parts = headings.some((heading) => heading.rank === 0);

  const flow: FlowItem[] = [];
  let nextHeading = 0;
  let nextEvent = 0;
  let owner: Heading | null = null;
  for (const frame of frames) {
    while (nextHeading < headings.length && headings[nextHeading].frameIndex <= frame.index) {
      flow.push({ kind: 'heading', heading: headings[nextHeading++] });
    }
    while (nextEvent < events.length && events[nextEvent].frameIndex <= frame.index) {
      owner = events[nextEvent++].owner;
    }
    frame.heading = owner;
    if (owner) owner.frames.push(frame);
    flow.push({ kind: 'frame', frame });
  }
  // Headings that point past the last frame (empty document or broken outline).
  while (nextHeading < headings.length) flow.push({ kind: 'heading', heading: headings[nextHeading++] });

  const tags = applyTags(raw, frames);
  return {
    title: raw.title, numPages: raw.numPages, frames, headings, roots, chapters, parts, flow, leafBookmarks: leafMode, frameOfPage,
    tags,
  };
}

/**
 * Gives each frame the tags of its page label and returns the tags some frame carries. Labels
 * of the record that name no frame are ignored, and so are tags only they carry.
 */
function applyTags(raw: RawDocument, frames: Frame[]): Tag[] {
  const record = parseTagRecord(raw.tagRecord);
  if (!record) return [];
  const carried = new Set<string>();
  for (const frame of frames) {
    const keys = record.byLabel.get(frame.label);
    if (!keys) continue;
    frame.tags = [...keys];
    for (const key of keys) carried.add(key);
  }
  return record.tags.filter((tag) => carried.has(tag.key));
}

/** The leading number of a title ("4.", "12", "4.2"), or null. */
function leadingNumber(title: string): string | null {
  return /^(\d+(?:\.\d+)*\.?)\s+\S/.exec(title.trim())?.[1] ?? null;
}

/**
 * Whether a heading wraps chapters, as a `\part` does: its title has no leading number, and
 * among its sub-headings at least one has a leading number and all those that do have one of
 * a single component ("4." or "12", not "4.2"). Only at the top or inside another part.
 */
export function isPart(heading: Heading): boolean {
  if (leadingNumber(heading.title) !== null) return false;
  const numbers = heading.children.map((child) => leadingNumber(child.title)).filter((n): n is string => n !== null);
  return numbers.length > 0 && numbers.every((n) => /^\d+\.?$/.test(n));
}

/** The chapter (heading of rank 1) a heading lies in; null for a part and outside chapters. */
export function chapterOf(heading: Heading | null): Heading | null {
  let h = heading;
  while (h && h.rank > 1) h = h.parent;
  return h && h.rank === 1 ? h : null;
}

/** Number of entries in an outline, counting all levels. */
export function countOutline(items: readonly RawOutlineItem[]): number {
  let n = 0;
  for (const item of items) n += 1 + countOutline(item.children);
  return n;
}

/**
 * The first `count` entries of an outline in document order, as a tree. Entries that lose
 * their children this way keep counting as branches. Used to show the structure of a PDF
 * while the targets of its later bookmarks are still being read.
 */
export function outlinePrefix(items: readonly RawOutlineItem[], count: number): RawOutlineItem[] {
  let left = count;
  const take = (list: readonly RawOutlineItem[]): RawOutlineItem[] => {
    const out: RawOutlineItem[] = [];
    for (const item of list) {
      if (left <= 0) break;
      left--;
      const children = take(item.children);
      out.push({ ...item, children, branch: item.branch === true || item.children.length > 0 });
    }
    return out;
  };
  return take(items);
}

/** Headings from the outermost to the one the frame is listed under. */
export function headingPath(heading: Heading | null): Heading[] {
  const path: Heading[] = [];
  for (let h = heading; h; h = h.parent) path.unshift(h);
  return path;
}

/** First frame with this page label, or null. */
export function findFrameByLabel(model: DocumentModel, label: string): Frame | null {
  return model.frames.find((frame) => frame.label === label) ?? null;
}

/** All frames under a heading, including those of its sub-headings. */
export function framesUnder(heading: Heading): Frame[] {
  const out = [...heading.frames];
  for (const child of heading.children) out.push(...framesUnder(child));
  return out.sort((a, b) => a.index - b.index);
}
