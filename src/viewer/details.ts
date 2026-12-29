/* The details of the events of `<sectile-viewer>`, and the values of its properties that are objects. */
import type { PageTag } from '../core/pagetags.js';
import type { DocumentModel, RawOutlineItem } from '../core/model.js';
import type { ShownPage } from './extension.js';

/** Detail of the `pagechange` event: the page shown now; null once none is shown. */
export type PageChangeDetail = ShownPage | null;

/** One PDF of several, see `SectileViewer.sources`. */
export interface SourceInput {
  url: string;
  /** File name, for notes and the download list. Default: from the address. */
  name?: string;
  /** Tells the PDFs apart in slide names. Default: the name without `.pdf`. Made unique. */
  key?: string;
  /** Words of the PDF's heading. Default: those of its one top heading, then the PDF's title, then its key. */
  title?: string | null;
  /** As the element's `cacheKey`, for this PDF. */
  cacheKey?: string | null;
  /** As the element's `outline`, in pages of this PDF. */
  outline?: RawOutlineItem[] | null;
  /** As the element's `pageTags`, in pages of this PDF. */
  pageTags?: PageTag[] | null;
}

/** A place in the grid, see `SectileViewer.place`. */
export interface Place {
  slide: string;
  fraction?: number;
  offset?: number;
}

/** Detail of the `largeview` event: the large view of a slide opened or closed. */
export interface LargeViewDetail { open: boolean }

/** Detail of the `select` event: the slide the reader activated. */
export interface SelectDetail {
  /** Index of the frame in the document model. */
  frameIndex: number;
  /** Overlay step, 0-based. */
  step: number;
  /** 0-based page index, counted through all PDFs shown. */
  pageIndex: number;
  /** PDF page label of the slide. */
  pageLabel: string;
  /** From a bookmark or a sections list. */
  title: string | null;
  /** Read from the slide itself; null where none was, or not yet. */
  readTitle: string | null;
}

/** Detail of the `loaded` and `ready` events. */
export interface ReadyDetail {
  title: string | null;
  frames: number;
  pages: number;
  model: DocumentModel;
}

/** Detail of the `selectionchange` event. */
export interface SelectionDetail {
  /** Page labels of the selected slides, in document order. */
  labels: string[];
  /** The same as text with ranges, e.g. `0:02-0:05, 1:03`. */
  text: string;
  /** Indices of the selected frames in the document model. */
  frames: number[];
}

/** Detail of the `bartoggle` event. */
export interface BarToggleDetail {
  /** True when the bar is open now. */
  open: boolean;
}

/** Detail of the `outlinechange` event. */
export interface OutlineDetail {
  /** True when the headings come from a given outline, not from the PDF's bookmarks. */
  given: boolean;
}

/** Detail of the `outlinecheck` event: how well the titles of a given outline stand on their pages. */
export interface OutlineCheckDetail {
  /** Share of the titles found on their pages; null without any that could be looked for. */
  share: number | null;
  /** The pages, from 1, of the titles that are not on theirs. */
  off: number[];
  /** A shift of all page numbers that would fit clearly better. */
  shift: number | null;
}

/** Detail of the `sectionsanswer` event: an assistant's answer pasted into the panel was taken. */
export interface SectionsAnswerDetail {
  /** All that was pasted: it may hold sections for PDFs that are not shown. */
  text: string;
  /** The PDFs shown that got sections from it, by file name. */
  names: string[];
  /** True when the reader took it back with "Undo". */
  undone: boolean;
  /** True when the reader removed the sections given for the PDFs of `names`; `text` is empty. */
  removed?: boolean;
}

/** Detail of the `filter` event. */
export interface FilterDetail {
  query: string;
  /** Number of frames shown. */
  count: number;
  total: number;
  /** What becomes of the frames not found: left out of the grid, left out with every heading kept, or kept there greyed. */
  unmatched: 'hide' | 'headings' | 'grey';
}
