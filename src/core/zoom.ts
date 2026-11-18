/** Zoom is the tile width in CSS pixels. These helpers do the arithmetic. */

/** How many tiles of this width fit into the row. At least one. */
export function columnsFor(tileWidth: number, rowWidth: number, gap: number): number {
  return Math.max(1, Math.floor((rowWidth + gap) / (tileWidth + gap)));
}

/** The tile width at which `columns` tiles fill the row exactly. */
export function fitWidth(columns: number, rowWidth: number, gap: number): number {
  return (rowWidth - (columns - 1) * gap) / columns;
}

export interface ZoomRange {
  min: number;
  max: number;
}

/** Smallest and largest tile width for a row: from an overview to one tile per row. */
export function zoomRange(rowWidth: number, gap: number): ZoomRange {
  const max = Math.max(40, rowWidth);
  // At least ten tiles per row on a wide screen, but tiles never get unreadably small.
  const min = Math.min(max, Math.max(56, Math.min(120, fitWidth(10, rowWidth, gap))));
  return { min, max };
}

export function clampZoom(tileWidth: number, rowWidth: number, gap: number): number {
  const { min, max } = zoomRange(rowWidth, gap);
  return Math.min(max, Math.max(min, tileWidth));
}

/**
 * The next tile width, in the given direction, at which a whole number of columns
 * fills the row exactly. Returns the current width when there is none.
 */
export function snapZoom(tileWidth: number, rowWidth: number, gap: number, direction: 'in' | 'out'): number {
  const { min, max } = zoomRange(rowWidth, gap);
  const eps = 0.5;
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
