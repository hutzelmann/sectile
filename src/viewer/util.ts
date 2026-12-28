/*
 * What the element computes without its own state: keys of rows, moves of the selection,
 * heading elements, device pixels and what it keeps in the browser.
 */
import { html, type TemplateResult } from 'lit';
import { chapterOf, type DocumentModel, type Heading } from '../core/model.js';
import type { Cell, Row, TileSpec } from '../core/layout.js';
import { coverStart } from '../core/cover.js';
import type { SelectionMove } from '../core/selection.js';
import { calledBy, readTitles, type PageLines } from '../core/titles.js';

/** Number of chapter background colours; chapters take them in turn. */
export const CHAPTER_COLOURS = 6;
const ZOOM_STORAGE_KEY = 'sectile.zoom';
/** Whether the remembered zoom level filled the row with whole columns. */
export const ZOOM_FILLS_STORAGE_KEY = 'sectile.zoom-fills';

export const rowKey = (row: Row): string =>
  row.kind === 'heading' ? `h${row.heading.id}`
    : row.kind === 'break' ? `b${row.top}`
      : row.kind === 'ghost' ? `g${row.heading.id}` : `t${cellKey(row.cells[0])}`;

export const cellKey = (cell: Cell): string =>
  cell.kind === 'tile' ? tileKey(cell.tile) : `${cell.kind === 'stub' ? 's' : 'g'}${cell.heading.id}`;

/**
 * The move of the selection a key stands for: the arrows, Home and End, the page keys, and
 * with Ctrl the arrows by section (left, right) and by chapter (up, down). Shift, which
 * extends the selection, is left to the caller.
 */
const MOVES: Record<string, SelectionMove> = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Home: 'rowStart', End: 'rowEnd', PageUp: 'pageUp', PageDown: 'pageDown',
};
const CTRL_MOVES: Record<string, SelectionMove> = {
  ArrowLeft: 'previousSection', ArrowRight: 'nextSection', ArrowUp: 'previousChapter', ArrowDown: 'nextChapter', Home: 'home', End: 'end',
};

/** Where a key leads in the grid: by page, row and screen; with Ctrl by section, chapter and to the ends. */
export function selectionMoveOf(event: KeyboardEvent): SelectionMove | null {
  const moves = event.ctrlKey ? CTRL_MOVES : MOVES;
  return Object.hasOwn(moves, event.key) ? moves[event.key] : null;
}

/** A heading element of this level: a row of its own, or the name of a group. */
export function headingElement(level: number, cls: string, style: string, id: number, content: TemplateResult): TemplateResult {
  switch (level) {
    case 1: return html`<h1 class=${cls} style=${style} data-heading=${id}>${content}</h1>`;
    case 2: return html`<h2 class=${cls} style=${style} data-heading=${id}>${content}</h2>`;
    case 3: return html`<h3 class=${cls} style=${style} data-heading=${id}>${content}</h3>`;
    case 4: return html`<h4 class=${cls} style=${style} data-heading=${id}>${content}</h4>`;
    case 5: return html`<h5 class=${cls} style=${style} data-heading=${id}>${content}</h5>`;
    default: return html`<h6 class=${cls} style=${style} data-heading=${id}>${content}</h6>`;
  }
}

/** Index of the slide a pile of this heading's slides starts from (see {@link coverStart}). */
export function coverStartOf(heading: Heading): number {
  return coverStart(heading.frames.map((frame) => frame.title !== null));
}

/** Number of slides under each heading, sub-headings included. */
export function countFrames(model: DocumentModel): Map<number, number> {
  const counts = new Map<number, number>();
  const count = (heading: Heading): number => {
    let n = heading.frames.length;
    for (const child of heading.children) n += count(child);
    counts.set(heading.id, n);
    return n;
  };
  for (const root of model.roots) count(root);
  return counts;
}

/** The last part of an address, as the name of a PDF without a title. */
/** Whether the keys pressed there are text, and none of the viewer's. */
export function isTextField(target: EventTarget | undefined): boolean {
  return target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement && target.type !== 'range');
}

export function fileNameOf(src: string | null): string {
  if (!src) return '';
  const path = src.split(/[?#]/)[0];
  const last = path.slice(path.lastIndexOf('/') + 1);
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
}

/** Position of a heading's chapter among the chapters of the deck; -1 for a part. */
export function chapterIndex(model: DocumentModel, heading: Heading): number {
  const chapter = chapterOf(heading);
  return chapter ? model.chapters.indexOf(chapter) : -1;
}

/** The strong colour of a heading's chapter, as a CSS value; none for a part. */
export function chapterStrong(model: DocumentModel, heading: Heading): string {
  const index = chapterIndex(model, heading);
  return index < 0 ? 'transparent' : `var(--_chapter-strong-${index % CHAPTER_COLOURS})`;
}

/** The row at this index, or the nearest one that holds a heading or tiles. */
export function contentRow(rows: readonly Row[], index: number): Exclude<Row, { kind: 'break' }> | null {
  for (let i = index; i < rows.length; i++) {
    const row = rows[i];
    if (row.kind !== 'break') return row;
  }
  for (let i = Math.min(index, rows.length) - 1; i >= 0; i--) {
    const row = rows[i];
    if (row.kind !== 'break') return row;
  }
  return null;
}

const tileKey = (tile: TileSpec): string => `${tile.frame.index}:${tile.whole ? 'w' : tile.step}`;

/** Device pixels per CSS pixel that previews are rendered for. Capped: beyond 3 nobody sees more. */
export function pixelRatio(): number {
  return Math.min(3, Math.max(1, window.devicePixelRatio || 1));
}

/**
 * A tile width that is a whole number of device pixels, at most the given one. Previews are
 * bitmaps of whole pixels; a tile of 235.8 px would make the browser resample every one.
 */
export function snapToPixels(width: number): number {
  const ratio = pixelRatio();
  return Math.max(1, Math.floor(width * ratio + 1e-6)) / ratio;
}

export function touchDistance(touches: TouchList): number {
  return Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
}

export function readStoredZoom(): number | null {
  try {
    const value = Number(window.localStorage.getItem(ZOOM_STORAGE_KEY));
    return Number.isFinite(value) && value >= 40 ? value : null;
  } catch {
    return null;
  }
}

export function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Keeps a choice of the reader in the browser; null forgets it. */
export function store(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // No storage: the choice lasts for this visit.
  }
}

export function readStoredFlag(key: string): boolean | null {
  const value = readStored(key);
  return value === '1' ? true : value === '0' ? false : null;
}

export function storeFlag(key: string, value: boolean): void {
  store(key, value ? '1' : '0');
}

/** Forgets what the viewer itself keeps, `sectile.<name>`: not what an extension keeps under `sectile.<id>.`. */
export function forgetStored(): void {
  try {
    for (const key of Object.keys(window.localStorage)) if (/^sectile\.[^.]+$/.test(key)) window.localStorage.removeItem(key);
  } catch {
    // No storage: nothing was kept.
  }
}

export function storeZoom(width: number, filled: boolean): void {
  try {
    window.localStorage.setItem(ZOOM_STORAGE_KEY, String(Math.round(width * 100) / 100));
    window.localStorage.setItem(ZOOM_FILLS_STORAGE_KEY, filled ? '1' : '0');
  } catch {
    // Storage may be unavailable (private mode, sandboxed frame). Zoom then starts fresh.
  }
}

export function resolveAsset(base: string, name: string): string {
  return new URL(name, base).href;
}

/**
 * The level of a heading's element: its rank, a chapter an `h1`; in a deck with parts one
 * deeper, so that a part is the `h1` and a chapter an `h2`.
 */
export function elementLevel(model: DocumentModel | null, heading: Heading): number {
  return Math.min(6, Math.max(1, heading.rank + (model?.parts ? 1 : 0)));
}

/** What a slide is called, see `calledBy`. */
export function titleOf(frame: { index: number; title: string | null }, read: readonly (string | null)[]): string | null {
  return calledBy(frame.title, read[frame.index]);
}

/** The titles read from the slides, by their index. Headers, footers and the place of headings
 *  belong to one PDF, so the slides of each are read on their own. */
export function titlesBySource(model: DocumentModel, heads: readonly (PageLines | undefined)[]): (string | null)[] {
  const titles: (string | null)[] = [];
  for (let source = 0; source < model.sources.length; source++) {
    const own = model.frames.filter((frame) => frame.source === source);
    const found = readTitles(own.map((frame) => heads[frame.index] ?? { portrait: false, lines: [] }));
    found.forEach(({ title }, i) => { titles[own[i].index] = title; });
  }
  return titles;
}
