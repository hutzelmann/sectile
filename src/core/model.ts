/**
 * Document model: frames, their overlay steps and the heading tree.
 * Pure data in, pure data out. Nothing here touches the DOM or PDF.js.
 */

import { STRUCTURE_READERS, isPartTitle, type Structure, type StructureReader } from './structure.js';
import { parseTagRecord, type Tag } from './tags.js';

export { AUTO_TITLE_MAX_RATIO, AUTO_TITLE_MIN_RATIO, resolveLeafMode } from './structure.js';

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
  /** How pages and bookmarks are read (see `structure.ts`); `auto` is `labels`. */
  structure?: 'auto' | 'labels' | 'pages' | StructureReader;
}

/** A slide: one or more consecutive pages that share a page label. */
export interface Frame {
  index: number;
  /** PDF page label, as the PDF prints it. Two slides may have the same one. */
  label: string;
  /** What addresses the slide: its label, made unique (see `uniqueNames`). */
  name: string;
  /** Index in {@link DocumentModel.sources} of the PDF that holds its pages. */
  source: number;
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

/** One of the PDFs a model is made of. */
export interface Source {
  /** Tells the PDFs of a deck apart; '' for the only one. */
  key: string;
  title: string | null;
  numPages: number;
}

export interface DocumentModel {
  title: string | null;
  sources: Source[];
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

/** Joins the parts of a page into its title. */
export const PART_SEPARATOR = ' · ';

export function buildModel(raw: RawDocument, settings: ModelSettings = {}): DocumentModel {
  const chosen = settings.structure ?? 'auto';
  // `auto`, and a name from an attribute that no reader has, mean `labels`.
  const reader = typeof chosen === 'function' ? chosen : STRUCTURE_READERS[chosen === 'pages' ? 'pages' : 'labels'];
  return assemble([{ raw, structure: reader(raw, settings) }]);
}

/** A PDF and what its structure reader made of it. */
interface Part { raw: RawDocument; structure: Structure }

/** Makes one model of the PDFs of a deck; for now of exactly one. */
function assemble(parts: readonly Part[]): DocumentModel {
  if (parts.length !== 1) throw new Error('a model is made of exactly one PDF');
  const [{ raw, structure }] = parts;
  const { frames, frameOfPage } = makeFrames(structure);
  const { headings, roots, events } = readOutline(structure, raw.numPages, frames, frameOfPage);
  rankHeadings(headings, structure);
  const chapters = headings.filter((heading) => heading.rank === 1);
  const hasParts = headings.some((heading) => heading.rank === 0);
  const flow = makeFlow(frames, headings, events);
  const tags = applyTags(raw, frames);
  return {
    title: raw.title, sources: [{ key: '', title: raw.title, numPages: raw.numPages }], numPages: raw.numPages, frames, headings, roots, chapters, parts: hasParts, flow,
    leafBookmarks: structure.leaves, frameOfPage, tags,
  };
}

function makeFrames(structure: Structure): { frames: Frame[]; frameOfPage: number[] } {
  const frameOfPage: number[] = [];
  const frames = structure.slides.map(({ label, name, pages }, index): Frame => {
    for (const page of pages) frameOfPage[page] = index;
    return { index, label, name, source: 0, pages: [...pages], title: null, parts: [], heading: null, tags: [] };
  });
  return { frames, frameOfPage };
}

/** Sets the heading under which the frames from `frameIndex` on are listed. */
interface OwnerEvent { frameIndex: number; owner: Heading | null }

/** Makes headings of the outline and gives the frames the titles of their bookmarks. */
function readOutline(structure: Structure, numPages: number, frames: Frame[], frameOfPage: readonly number[]) {
  const headings: Heading[] = [];
  const roots: Heading[] = [];
  const events: OwnerEvent[] = [];
  let position = 0;

  const nameFrame = (title: string) => {
    const frame = frames[position];
    if (!frame) return;
    frame.parts.push(title);
    if (structure.leaves === 'part') frame.title = frame.parts.join(PART_SEPARATOR);
    else if (frame.title === null) frame.title = title;
  };

  const walk = (items: readonly RawOutlineItem[], parent: Heading | null, level: number) => {
    for (const item of items) {
      const resolved = item.page !== null && item.page >= 0 && item.page < numPages;
      if (resolved) {
        // An outline that jumps backwards keeps its place in reading order.
        position = Math.max(position, frameOfPage[item.page!]);
      }
      const isLeaf = item.children.length === 0 && item.branch !== true;
      if (isLeaf && structure.leaves !== 'heading') {
        // A bookmark that points nowhere (a web link, a broken target) names no slide.
        if (!resolved) continue;
        nameFrame(item.title);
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
  walk(structure.outline, null, 1);
  return { headings, roots, events };
}

/** Headings come parents first, so a parent's rank is known before its children's. */
function rankHeadings(headings: readonly Heading[], structure: Structure): void {
  for (const heading of headings) {
    const parent = heading.parent;
    const top = !parent || parent.rank === 0;
    const part = top && structure.isPart(heading.title, heading.children.map((child) => child.title));
    heading.rank = part ? 0 : top ? 1 : parent.rank + 1;
  }
}

/** Headings and frames in reading order; puts each frame under its heading. */
function makeFlow(frames: readonly Frame[], headings: readonly Heading[], events: readonly OwnerEvent[]): FlowItem[] {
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
  return flow;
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

/** Whether a heading wraps chapters, by the rule of {@link isPartTitle}. */
export function isPart(heading: Heading): boolean {
  return isPartTitle(heading.title, heading.children.map((child) => child.title));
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

/** The frame of this name, or null. */
export function findFrame(model: DocumentModel, name: string): Frame | null {
  return model.frames.find((frame) => frame.name === name) ?? null;
}

/** The same as {@link findFrame}: a label that no earlier slide has is that slide's name. */
export function findFrameByLabel(model: DocumentModel, label: string): Frame | null {
  return findFrame(model, label);
}

/** All frames under a heading, including those of its sub-headings. */
export function framesUnder(heading: Heading): Frame[] {
  const out = [...heading.frames];
  for (const child of heading.children) out.push(...framesUnder(child));
  return out.sort((a, b) => a.index - b.index);
}
