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
  | { kind: 'tiles'; top: number; height: number; tiles: TileSpec[] };

export interface LayoutInput {
  model: DocumentModel;
  rowWidth: number;
  tileWidth: number;
  gap: number;
  /** Page height divided by page width. */
  aspect: number;
  /** Height of the caption below a tile. */
  captionHeight: number;
  /** Height of a heading row by level (index 0 = level 1); the last entry serves deeper levels. */
  headingHeights: readonly number[];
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
}

function hiddenByCollapse(heading: Heading | null, collapsed: ReadonlySet<number>): boolean {
  for (let h = heading; h; h = h.parent) if (collapsed.has(h.id)) return true;
  return false;
}

/** Places headings and tiles into rows with pixel positions. */
export function computeLayout(input: LayoutInput): Layout {
  const { model, rowWidth, tileWidth, gap } = input;
  const columns = Math.max(1, Math.floor((rowWidth + gap) / (tileWidth + gap)));
  const tileHeight = Math.round(tileWidth * input.aspect) + input.captionHeight;
  const rows: Row[] = [];
  const rowOfFrame = new Int32Array(model.frames.length).fill(-1);
  const rowOfHeading = new Int32Array(model.headings.length).fill(-1);
  let top = 0;
  let open: TileSpec[] | null = null;

  const closeRow = () => {
    if (open) top += tileHeight + gap;
    open = null;
  };

  for (const item of model.flow) {
    if (item.kind === 'heading') {
      const { heading } = item;
      if (input.shownHeadings && !input.shownHeadings.has(heading.id)) continue;
      if (hiddenByCollapse(heading.parent, input.collapsed)) continue;
      closeRow();
      const height = input.headingHeights[Math.min(heading.level, input.headingHeights.length) - 1];
      rowOfHeading[heading.id] = rows.length;
      rows.push({ kind: 'heading', top, height, heading, collapsed: input.collapsed.has(heading.id) });
      top += height;
      continue;
    }
    const { frame } = item;
    if (input.matches && !input.matches.has(frame.index)) continue;
    if (hiddenByCollapse(frame.heading, input.collapsed)) continue;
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
  return { rows, height: top, columns, tileHeight, rowOfFrame, rowOfHeading };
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
