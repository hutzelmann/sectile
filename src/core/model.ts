/**
 * Document model: frames, their overlay steps and the heading tree.
 * Pure data in, pure data out. Nothing here touches the DOM or PDF.js.
 */

import { headingWords, unclearHeadings } from './headings.js';
import { STRUCTURE_READERS, isPartTitle, type Structure, type StructureReader } from './structure.js';
import { normalTags, tagOf, type PageTag } from './pagetags.js';

/** A tag for pages by position: part of what a document is given from outside. */
export type { PageTag };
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
  /**
   * Whether the heading wraps chapters, where that is said and not read from the titles (see
   * `isPartTitle`). A change by hand says it of every heading, so that a name changes no rank.
   */
  part?: boolean;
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
  /**
   * Tags that are not in the PDF: added by the reader or read from a sections file. They add to
   * those of the record and take none away. See `pagetags.ts`.
   */
  pageTags?: readonly PageTag[] | null;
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
  /** Deck page of this PDF's first page: the pages of all sources before it. */
  firstPage: number;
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
  /** Frame index for each deck page: the pages counted through all sources. */
  frameOfPage: number[];
  /** The tags the deck's frames carry, in the order of the tag record; empty without one. */
  tags: Tag[];
}

/** Joins the parts of a page into its title. */
export const PART_SEPARATOR = ' · ';

/** One PDF of a deck, as given to {@link buildDeckModel}. */
export interface SourceRaw {
  raw: RawDocument;
  settings?: ModelSettings;
  /** Tells the PDFs apart. */
  key: string;
  /** Words of the PDF's heading. Default: the PDF's title, then its key. */
  title?: string | null;
  /** The file name and the title read from the first page: they tell apart headings that do not. */
  name?: string;
  firstTitle?: string | null;
}

export function buildModel(raw: RawDocument, settings: ModelSettings = {}): DocumentModel {
  return buildDeckModel([{ raw, settings, key: '' }]);
}

/**
 * The model of a deck of one or several PDFs. With several, every PDF is a chapter: it has one
 * heading of rank 1, and its own headings stand one level deeper.
 */
export function buildDeckModel(sources: readonly SourceRaw[], options: { title?: string | null } = {}): DocumentModel {
  if (sources.length === 0) throw new Error('a model is made of at least one PDF');
  return assemble(sources.map(partOf), options.title ?? null);
}

/** Which of these PDFs would not be told apart by their headings: their first pages are wanted. */
export function unclearSources(sources: readonly SourceRaw[]): boolean[] {
  return sources.length < 2 ? sources.map(() => false) : unclearHeadings(sources.map(partOf).map((part, i) => ownWords(part, outlined(part, i))));
}

function partOf({ raw, settings, key, title, name, firstTitle }: SourceRaw): Part {
  const chosen = settings?.structure ?? 'auto';
  // `auto`, and a name from an attribute that no reader has, mean `labels`.
  const reader = typeof chosen === 'function' ? chosen : STRUCTURE_READERS[chosen === 'pages' ? 'pages' : 'labels'];
  return { raw, structure: reader(raw, settings ?? {}), key, title: title ?? null, name: name ?? key, first: firstTitle ?? null };
}

/** The words a PDF of several brings for its heading. */
function ownWords(part: Part, own: Outlined): string {
  // A key that is only a number says nothing as a heading.
  return part.title ?? (loneTop(own)?.title || part.raw.title?.trim() || part.key.replace(/^\d+$/, ''));
}

/** A PDF and what its structure reader made of it. */
interface Part { raw: RawDocument; structure: Structure; key: string; title: string | null; name: string; first: string | null }

/** What one PDF gives the deck, counted from its own first slide. */
interface Outlined {
  frames: Frame[];
  frameOfPage: number[];
  headings: Heading[];
  roots: Heading[];
  events: OwnerEvent[];
}

function outlined({ raw, structure }: Part, source: number): Outlined {
  const { frames, frameOfPage } = makeFrames(structure, source);
  return { frames, frameOfPage, ...readOutline(structure, raw.numPages, frames, frameOfPage) };
}

/** The one heading of the top level that all slides but leading ones are below, or null. */
function loneTop({ roots, events }: Outlined): Heading | null {
  if (roots.length !== 1) return null;
  const [top] = roots;
  return events.slice(events.findIndex((event) => event.owner === top)).every((event) => event.owner) ? top : null;
}

/** Whether two titles say the same: without case, numbers and punctuation. */
function saysTheSame(title: string, other: string): boolean {
  const words = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}]+/gu, ' ').trim();
  // Titles without a word are the same only as written.
  return title === other || (words(title) !== '' && words(title) === words(other));
}

/**
 * Puts all of a PDF under one heading of the first level, and its own headings below it. A
 * lone top heading that says the same as the PDF's is that heading, so that it is not doubled.
 */
function underOneHeading(own: Outlined, words: string): void {
  let top = loneTop(own);
  if (top && saysTheSame(top.title, words)) {
    top.title = words;
    top.frameIndex = 0;
  } else {
    top = { id: 0, level: 1, rank: 1, title: words, parent: null, children: own.roots, frameIndex: 0, frames: [] };
    for (const heading of own.headings) heading.level++;
    for (const heading of own.roots) heading.parent = top;
    own.headings.unshift(top);
    own.roots = [top];
  }
  // Slides before the first heading stand directly under the PDF's.
  own.events = [{ frameIndex: 0, owner: top }, ...own.events.map(({ frameIndex, owner }) => ({ frameIndex, owner: owner ?? top }))];
}

/** Makes one model of the PDFs of a deck. */
function assemble(parts: readonly Part[], title: string | null): DocumentModel {
  const several = parts.length > 1;
  const model: Outlined = { frames: [], frameOfPage: [], headings: [], roots: [], events: [] };
  const sources: Source[] = [];
  const tags: Tag[] = [];
  let firstPage = 0;
  const keys = new Set<string>();
  const owns = parts.map(outlined);
  const headed = several ? headingWords(parts.map((part, i) => ({ words: ownWords(part, owns[i]), name: part.name, first: part.first }))) : [];
  parts.forEach((part, source) => {
    const own = owns[source];
    const words = several ? headed[source] : part.title ?? part.raw.title;
    if (several) underOneHeading(own, words ?? '');
    // Two PDFs given one key are told apart as two slides of one label are.
    let key = part.key;
    while (keys.has(key)) key = `${key} (p. ${firstPage + 1})`;
    keys.add(key);
    if (several) for (const frame of own.frames) frame.name = `${key}/${frame.name}`;
    sources.push({ key, title: words, numPages: part.raw.numPages, firstPage });
    addTags(tags, part.raw, own.frames);
    append(model, own, firstPage);
    firstPage += part.raw.numPages;
  });
  const { frames, frameOfPage, headings, roots, events } = model;
  // In a deck of several PDFs no heading is a part: the rank is the level.
  if (!several) rankHeadings(headings, parts[0].structure);
  else for (const heading of headings) heading.rank = heading.level;
  const chapters = headings.filter((heading) => heading.rank === 1);
  const hasParts = headings.some((heading) => heading.rank === 0);
  const flow = makeFlow(frames, headings, events);
  const leaves = parts[0].structure.leaves;
  return {
    title: title ?? (several ? null : parts[0].raw.title), sources, numPages: firstPage, frames, headings, roots, chapters, parts: hasParts, flow,
    leafBookmarks: parts.every((part) => part.structure.leaves === leaves) ? leaves : 'title', frameOfPage, tags,
  };
}

/** Tags the slides of a PDF and adds its tags to the deck's: one tag per key, in order of first use. */
function addTags(tags: Tag[], raw: RawDocument, frames: Frame[]): void {
  for (const tag of applyTags(raw, frames)) if (!tags.some((known) => known.key === tag.key)) tags.push(tag);
  // A slide's keys stand in the order of the deck's tags.
  for (const frame of frames) frame.tags = tags.map((tag) => tag.key).filter((key) => frame.tags.includes(key));
}

/** Adds a PDF behind those already in the deck, counting its slides, pages and headings on. */
function append(deck: Outlined, own: Outlined, firstPage: number): void {
  const offset = deck.frames.length;
  for (const frame of own.frames) {
    frame.index += offset;
    deck.frames.push(frame);
  }
  own.frameOfPage.forEach((frame, page) => {
    deck.frameOfPage[firstPage + page] = frame + offset;
  });
  for (const heading of own.headings) {
    heading.id = deck.headings.length;
    heading.frameIndex += offset;
    deck.headings.push(heading);
  }
  deck.roots.push(...own.roots);
  deck.events.push(...own.events.map(({ frameIndex, owner }) => ({ frameIndex: frameIndex + offset, owner })));
}

function makeFrames(structure: Structure, source: number): { frames: Frame[]; frameOfPage: number[] } {
  const frameOfPage: number[] = [];
  const frames = structure.slides.map(({ label, name, pages }, index): Frame => {
    for (const page of pages) frameOfPage[page] = index;
    return { index, label, name, source, pages: [...pages], title: null, parts: [], heading: null, tags: [] };
  });
  return { frames, frameOfPage };
}

/** Sets the heading under which the frames from `frameIndex` on are listed. */
interface OwnerEvent { frameIndex: number; owner: Heading | null }

/** The headings whose outline entry says whether they are a part. */
const saidPart = new WeakMap<Heading, boolean>();

/** Makes headings of the outline and gives the frames the titles of their bookmarks. */
function readOutline(structure: Structure, numPages: number, frames: Frame[], frameOfPage: readonly number[]) {
  const headings: Heading[] = [];
  const roots: Heading[] = [];
  const events: OwnerEvent[] = [];
  let position = 0;

  const nameFrame = (title: string) => {
    const frame = frames[position];
    // A bookmark without a title only says where its slide belongs.
    if (!frame || title.trim() === '') return;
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
      if (isLeaf && (structure.leaves !== 'heading' || item.title.trim() === '')) {
        // A bookmark that points nowhere (a web link, a broken target) names no slide.
        if (!resolved) continue;
        nameFrame(item.title);
        events.push({ frameIndex: position, owner: parent });
        continue;
      }
      // A heading needs a title: what lies below a blank bookmark moves up a level.
      if (item.title.trim() === '') {
        events.push({ frameIndex: position, owner: parent });
        walk(item.children, parent, level);
        continue;
      }
      const heading: Heading = {
        id: headings.length, level, rank: level, title: item.title, parent, children: [], frameIndex: position, frames: [],
      };
      if (item.part !== undefined) saidPart.set(heading, item.part);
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
    const part = top && (saidPart.get(heading) ?? structure.isPart(heading.title, heading.children.map((child) => child.title)));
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
 * of the record that name no frame are ignored, and so are tags only they carry. Tags given
 * for pages (`pageTags`) come after those of the record: a slide carries one where any of its
 * pages does, and a tag of a key the record has is that tag, under the record's name.
 */
function applyTags(raw: RawDocument, frames: Frame[]): Tag[] {
  const record = parseTagRecord(raw.tagRecord);
  const carried = new Set<string>();
  for (const frame of frames) {
    const keys = record?.byLabel.get(frame.label);
    if (!keys) continue;
    frame.tags = [...keys];
    for (const key of keys) carried.add(key);
  }
  const tags = (record?.tags ?? []).filter((tag) => carried.has(tag.key));
  for (const added of normalTags(raw.pageTags ?? [])) {
    const tag = tagOf(added);
    const pages = new Set(added.pages);
    const tagged = frames.filter((frame) => frame.pages.some((page) => pages.has(page)));
    if (tagged.length === 0) continue;
    for (const frame of tagged) if (!frame.tags.includes(tag.key)) frame.tags.push(tag.key);
    if (!tags.some((known) => known.key === tag.key)) tags.push(tag);
  }
  return tags;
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

/** The deck page of a step of a slide: `Frame.pages` are pages within the slide's own PDF. */
export function pageAt(model: DocumentModel, frame: Frame, step: number): number {
  return model.sources[frame.source].firstPage + frame.pages[step];
}

/** The PDF of a deck page and the page within it. */
export function sourcePage(model: DocumentModel, page: number): { source: number; page: number } {
  let source = model.sources.length - 1;
  while (source > 0 && model.sources[source].firstPage > page) source--;
  return { source, page: page - model.sources[source].firstPage };
}

/** The first slide of this label in the PDF of this key, for data that is kept per PDF. */
export function frameIn(model: DocumentModel, sourceKey: string, label: string): Frame | null {
  const source = model.sources.findIndex((each) => each.key === sourceKey);
  return model.frames.find((frame) => frame.source === source && frame.label === label) ?? null;
}

/** The frame of this name, or null. */
export function findFrame(model: DocumentModel, name: string): Frame | null {
  return model.frames.find((frame) => frame.name === name) ?? null;
}

/**
 * The slide a reader means by what they typed while looking at `from`: in a deck of several
 * PDFs a label is one of the PDF looked at; else it is a name, such as "2/3".
 */
export function findTyped(model: DocumentModel, typed: string, from: Frame | null): Frame | null {
  const here = model.sources.length > 1 && from ? findFrame(model, `${model.sources[from.source].key}/${typed}`) : null;
  return here ?? findFrame(model, typed);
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

/**
 * What a card is called in words: a slide where the PDF has slides that build up over several
 * pages, else a page.
 */
export function cardWord(model: Pick<DocumentModel, 'frames'> | null | undefined): 'slide' | 'page' {
  return model?.frames.some((frame) => frame.pages.length > 1) ? 'slide' : 'page';
}
