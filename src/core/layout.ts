import type { DocumentModel, Frame, Heading } from './model.js';

/** One tile: a frame, or a single overlay step of an unfolded frame. */
export interface TileSpec {
  frame: Frame;
  /** Step shown on the tile (index into `frame.pages`). */
  step: number;
  /** True when the tile stands for the whole frame, false for a single unfolded step. */
  whole: boolean;
}

export type Row =
  | { kind: 'heading'; top: number; height: number; heading: Heading; collapsed: boolean }
  | { kind: 'tiles'; top: number; height: number; tiles: TileSpec[] }
  /** A divider where the frames that follow leave the section above without a new heading. */
  | { kind: 'break'; top: number; height: number }
  /** A placeholder, the size of a tile, for a section none of whose own slides match the filter. */
  | { kind: 'ghost'; top: number; height: number; heading: Heading };

export interface LayoutInput {
  model: DocumentModel;
  rowWidth: number;
  tileWidth: number;
  gap: number;
  /** Page height divided by page width. */
  aspect: number;
  /**
   * Height of the slide picture on a tile. Defaults to the tile width times `aspect`,
   * rounded; a viewer that renders previews at device pixels passes the exact value.
   */
  imageHeight?: number;
  /** Height of the caption below a tile. */
  captionHeight: number;
  /** Height of a heading row by level (index 0 = level 1); the last entry serves deeper levels. */
  headingHeights: readonly number[];
  /** Height of the divider row; 0 leaves dividers out. */
  breakHeight?: number;
  /** Ids of collapsed headings. */
  collapsed: ReadonlySet<number>;
  /** Indices of unfolded frames. */
  unfolded: ReadonlySet<number>;
  /** True when every step is its own tile. */
  expandAll: boolean;
  /** Frames that pass the search filter, or null for no filter. */
  matches: ReadonlySet<number> | null;
  /** Headings shown under the filter, or null for no filter. */
  shownHeadings: ReadonlySet<number> | null;
  /**
   * Under a filter, keep every heading and put a placeholder where a section's own slides
   * all fail the filter. Without it, such sections disappear.
   */
  keepEmptySections?: boolean;
}

export interface Layout {
  rows: Row[];
  height: number;
  columns: number;
  tileHeight: number;
  /** Row index of each frame's first tile; -1 when the frame is hidden. */
  rowOfFrame: Int32Array;
  /** Row index of each heading; -1 when the heading is hidden. */
  rowOfHeading: Int32Array;
  /** The stretch of the grid each chapter (top-level heading) takes, top to bottom. */
  bands: Band[];
}

/** The rows of one chapter: from its heading to the start of whatever follows. */
export interface Band {
  top: number;
  height: number;
  chapter: Heading;
  /** Position of the chapter among the top-level headings of the document, from 0. */
  index: number;
}

function chapterOf(heading: Heading | null): Heading | null {
  let h = heading;
  while (h?.parent) h = h.parent;
  return h;
}

function computeBands(rows: readonly Row[], height: number, roots: readonly Heading[]): Band[] {
  const bands: Band[] = [];
  const state: { open: Band | null } = { open: null };
  const close = (at: number) => {
    if (state.open) state.open.height = at - state.open.top;
    state.open = null;
  };
  for (let i = 0; i < rows.length; i++) {
    // A divider belongs to what follows it.
    let content = i;
    while (content < rows.length && rows[content].kind === 'break') content++;
    const row = rows[content];
    const chapter = !row ? null
      : row.kind === 'tiles' ? chapterOf(row.tiles[0].frame.heading)
        : row.kind === 'break' ? null : chapterOf(row.heading);
    if ((state.open?.chapter ?? null) !== chapter) {
      close(rows[i].top);
      if (chapter) {
        state.open = { top: rows[i].top, height: 0, chapter, index: roots.indexOf(chapter) };
        bands.push(state.open);
      }
    }
    i = Math.max(i, content);
  }
  close(height);
  return bands;
}

function hiddenByCollapse(heading: Heading | null, collapsed: ReadonlySet<number>): boolean {
  for (let h = heading; h; h = h.parent) if (collapsed.has(h.id)) return true;
  return false;
}

/** Places headings and tiles into rows with pixel positions. */
export function computeLayout(input: LayoutInput): Layout {
  const { model, rowWidth, tileWidth, gap } = input;
  const columns = Math.max(1, Math.floor((rowWidth + gap) / (tileWidth + gap)));
  const tileHeight = (input.imageHeight ?? Math.round(tileWidth * input.aspect)) + input.captionHeight;
  const rows: Row[] = [];
  const rowOfFrame = new Int32Array(model.frames.length).fill(-1);
  const rowOfHeading = new Int32Array(model.headings.length).fill(-1);
  let top = 0;
  let open: TileSpec[] | null = null;
  // What the next frame follows: the heading of the row above it, or the heading the last
  // placed frame is listed under. `undefined` at the very start.
  let lastOwner: Heading | null | undefined;
  const breakHeight = input.breakHeight ?? 0;
  const keepEmpty = input.matches !== null && input.keepEmptySections === true;
  // Sections that got their placeholder, and sections with a slide of their own that matches.
  const ghosted = new Set<number>();
  const alive = new Set<number>();
  if (keepEmpty) {
    for (const index of input.matches!) {
      const owner = model.frames[index]?.heading;
      if (owner) alive.add(owner.id);
    }
  }

  const closeRow = () => {
    if (open) top += tileHeight + gap;
    open = null;
  };

  for (const item of model.flow) {
    if (item.kind === 'heading') {
      const { heading } = item;
      if (!keepEmpty && input.shownHeadings && !input.shownHeadings.has(heading.id)) continue;
      if (hiddenByCollapse(heading.parent, input.collapsed)) continue;
      closeRow();
      const height = input.headingHeights[Math.min(heading.level, input.headingHeights.length) - 1];
      rowOfHeading[heading.id] = rows.length;
      rows.push({ kind: 'heading', top, height, heading, collapsed: input.collapsed.has(heading.id) });
      top += height;
      lastOwner = heading;
      continue;
    }
    const { frame } = item;
    if (input.matches && !input.matches.has(frame.index)) {
      const owner = frame.heading;
      if (keepEmpty && owner && !alive.has(owner.id) && !ghosted.has(owner.id)
        && !hiddenByCollapse(owner, input.collapsed)) {
        // The first slide of a section that has no match of its own: one placeholder for all.
        ghosted.add(owner.id);
        closeRow();
        if (lastOwner !== undefined && lastOwner !== owner && breakHeight > 0) {
          rows.push({ kind: 'break', top, height: breakHeight });
          top += breakHeight;
        }
        rows.push({ kind: 'ghost', top, height: tileHeight, heading: owner });
        top += tileHeight + gap;
        lastOwner = owner;
      }
      continue;
    }
    if (hiddenByCollapse(frame.heading, input.collapsed)) continue;
    if (lastOwner !== undefined && lastOwner !== frame.heading) {
      // These frames belong to an outer section again (or to none), with no heading to say
      // so: a slide after the last subsection (also a collapsed one), or a top-level slide
      // after the last chapter.
      closeRow();
      if (breakHeight > 0) {
        rows.push({ kind: 'break', top, height: breakHeight });
        top += breakHeight;
      }
    }
    lastOwner = frame.heading;
    const separate = frame.pages.length > 1 && (input.expandAll || input.unfolded.has(frame.index));
    const specs: TileSpec[] = separate
      ? frame.pages.map((_, step) => ({ frame, step, whole: false }))
      : [{ frame, step: frame.pages.length - 1, whole: true }];
    for (const spec of specs) {
      if (!open || open.length >= columns) {
        closeRow();
        open = [];
        rows.push({ kind: 'tiles', top, height: tileHeight, tiles: open });
      }
      if (rowOfFrame[frame.index] === -1) rowOfFrame[frame.index] = rows.length - 1;
      open.push(spec);
    }
  }
  closeRow();
  const bands = computeBands(rows, top, model.roots);
  return { rows, height: top, columns, tileHeight, rowOfFrame, rowOfHeading, bands };
}

/** Index of the last row that starts at or above `y` (binary search). */
export function rowAt(rows: readonly Row[], y: number): number {
  let lo = 0;
  let hi = rows.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (rows[mid].top <= y) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}
