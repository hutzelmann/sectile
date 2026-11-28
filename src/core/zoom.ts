/** Zoom is the tile width in CSS pixels. These helpers do the arithmetic. */

/**
 * The space between tiles: a fixed number of pixels, or a rule that gives it for a tile
 * width, so that small tiles can stand closer together than large ones.
 */
export type Gap = number | ((tileWidth: number) => number);

const gapAt = (gap: Gap, tileWidth: number): number => (typeof gap === 'number' ? gap : gap(tileWidth));

/**
 * Space between tiles in proportion to their width: about 7 %, at least 4 px so tiles
 * never touch, at most `max` so a single large slide is not lost in white space.
 */
export function gapFor(tileWidth: number, max = 24): number {
  return Math.round(Math.min(max, Math.max(4, tileWidth * 0.072)));
}

/** How many tiles of this width fit into the row. At least one. */
export function columnsFor(tileWidth: number, rowWidth: number, gap: Gap): number {
  const space = gapAt(gap, tileWidth);
  return Math.max(1, Math.floor((rowWidth + space) / (tileWidth + space)));
}

/**
 * The tile width at which `columns` tiles fill the row exactly. Where the gap is a whole
 * number of pixels and no width fills the row exactly, the largest width at which the
 * columns still fit.
 */
export function fitWidth(columns: number, rowWidth: number, gap: Gap): number {
  if (typeof gap === 'number') return (rowWidth - (columns - 1) * gap) / columns;
  const fits = (width: number) => columns * width + (columns - 1) * gap(width) <= rowWidth + 1e-6;
  // The gap depends on the width and the width on the gap: a few rounds settle it.
  let width = rowWidth / columns;
  let next = width;
  for (let round = 0; round < 8; round++) {
    next = (rowWidth - (columns - 1) * gap(width)) / columns;
    if (Math.abs(next - width) < 0.01 && fits(next)) return next;
    width = next;
  }
  // The gap jumps by a pixel between two widths, one too wide for the row, the other leaving
  // space: the largest width that fits lies just below the jump.
  let high = Math.max(width, next, (rowWidth - (columns - 1) * gap(width)) / columns);
  if (fits(high)) return high;
  let low = (rowWidth - (columns - 1) * gap(high)) / columns;
  for (let round = 0; round < 40; round++) {
    const mid = (low + high) / 2;
    if (fits(mid)) low = mid;
    else high = mid;
  }
  return low;
}

/**
 * True when whole columns of this width fill the row: the width at which its own number of
 * columns fills the row exactly is less than a pixel larger. The viewer snaps tiles to whole
 * device pixels, so a filled row may be up to a pixel short.
 */
export function fills(tileWidth: number, rowWidth: number, gap: Gap): boolean {
  const fit = fitWidth(columnsFor(tileWidth, rowWidth, gap), rowWidth, gap);
  return fit - tileWidth < 1;
}

/**
 * The tile width at which whole columns fill the row, with the number of columns whose
 * tiles come closest to `wish`. Closeness is the factor between the two widths; a width
 * below the wish counts `shrink` times, so with 2 large tiles lose a column rather than
 * shrink. A number of columns whose tiles would be smaller than the smallest zoom is not
 * taken.
 */
export function fillNearest(wish: number, rowWidth: number, gap: Gap, shrink = 1): number {
  const { min } = zoomRange(rowWidth, gap);
  const space = gapAt(gap, wish);
  const ratio = (rowWidth + space) / (wish + space);
  let best = rowWidth;
  let distance = Infinity;
  for (const columns of new Set([Math.max(1, Math.floor(ratio)), Math.max(1, Math.ceil(ratio))])) {
    const width = fitWidth(columns, rowWidth, gap);
    if (columns > 1 && width < min - 1e-6) continue;
    const factor = Math.abs(Math.log(width / wish)) * (width < wish ? shrink : 1);
    if (factor < distance) {
      best = width;
      distance = factor;
    }
  }
  if (distance === Infinity) return fitWidth(columnsFor(min, rowWidth, gap), rowWidth, gap);
  return best;
}

export interface ZoomRange {
  min: number;
  max: number;
}

/** Smallest and largest tile width for a row: from an overview to one tile per row. */
export function zoomRange(rowWidth: number, gap: Gap): ZoomRange {
  const max = Math.max(40, rowWidth);
  // At least ten tiles per row on a wide screen, but tiles never get unreadably small.
  const min = Math.min(max, Math.max(56, Math.min(120, fitWidth(10, rowWidth, gap))));
  return { min, max };
}

export function clampZoom(tileWidth: number, rowWidth: number, gap: Gap): number {
  const { min, max } = zoomRange(rowWidth, gap);
  return Math.min(max, Math.max(min, tileWidth));
}

/**
 * The next tile width, in the given direction, at which a whole number of columns
 * fills the row exactly. Returns the current width when there is none.
 */
export function snapZoom(tileWidth: number, rowWidth: number, gap: Gap, direction: 'in' | 'out'): number {
  const { min, max } = zoomRange(rowWidth, gap);
  // Widths within a pixel count as the same: the viewer snaps tiles to whole device pixels,
  // so a row that is "filled" may be up to a pixel short of the exact fit.
  const eps = 1;
  const maxColumns = columnsFor(min, rowWidth, gap);
  if (direction === 'in') {
    for (let columns = maxColumns; columns >= 1; columns--) {
      const width = fitWidth(columns, rowWidth, gap);
      if (width > tileWidth + eps) return Math.min(max, width);
    }
    return tileWidth;
  }
  for (let columns = 1; columns <= maxColumns; columns++) {
    const width = fitWidth(columns, rowWidth, gap);
    if (width < tileWidth - eps && width >= min - eps) return Math.max(min, width);
  }
  // No fit width left between here and the smallest tile: go to the smallest.
  return Math.min(tileWidth, min);
}

/** Slider position 0..1 for a tile width, on a logarithmic scale. */
export function zoomToSlider(tileWidth: number, range: ZoomRange): number {
  if (range.max <= range.min) return 1;
  return Math.log(tileWidth / range.min) / Math.log(range.max / range.min);
}

export function sliderToZoom(position: number, range: ZoomRange): number {
  return range.min * Math.pow(range.max / range.min, Math.min(1, Math.max(0, position)));
}
