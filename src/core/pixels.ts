/**
 * Whether two renderings of a page look the same. Pure logic on RGBA bytes; the thumbnail
 * source reads them from its canvases.
 */

/** Largest difference in one channel that still counts as the same picture: rounding noise. */
export const PIXEL_TOLERANCE = 4;

/**
 * True when two RGBA pictures have the same size and no channel of any pixel differs by
 * more than `tolerance`. The same page rendered the same way gives the same bytes; a real
 * edit changes far more than the tolerance.
 */
export function samePixels(
  a: ArrayLike<number>, aWidth: number, aHeight: number,
  b: ArrayLike<number>, bWidth: number, bHeight: number,
  tolerance: number = PIXEL_TOLERANCE,
): boolean {
  if (aWidth !== bWidth || aHeight !== bHeight) return false;
  const length = aWidth * aHeight * 4;
  if (a.length !== length || b.length !== length) return false;
  for (let i = 0; i < length; i++) {
    const difference = a[i] - b[i];
    if (difference > tolerance || difference < -tolerance) return false;
  }
  return true;
}

// ---------------------------------------------------------------- coarse picture signatures

/** Columns and rows of the grid a small rendering of a slide is reduced to. */
export const PICTURE_GRID = { columns: 16, rows: 9 } as const;

/**
 * How far two pictures of a slide may differ and still count as equal. A cell is the mean
 * brightness (0 to 255) of a sixteenth by a ninth of the slide. A page number whose digits
 * changed moves one or two cells by a few steps; a replaced figure moves many by far more.
 */
export const PICTURE_TOLERANCE = { cell: 12, total: 40 } as const;

/**
 * Reduces RGBA pixels to a coarse grid of mean brightness, one byte per cell, row by row.
 * Two renderings of the same slide give nearly the same grid; see {@link picturesDiffer}.
 */
export function pictureSignature(
  rgba: ArrayLike<number>, width: number, height: number,
  columns: number = PICTURE_GRID.columns, rows: number = PICTURE_GRID.rows,
): Uint8Array {
  const sums = new Float64Array(columns * rows);
  const counts = new Uint32Array(columns * rows);
  for (let y = 0; y < height; y++) {
    const row = Math.min(rows - 1, Math.floor((y * rows) / height));
    for (let x = 0; x < width; x++) {
      const cell = row * columns + Math.min(columns - 1, Math.floor((x * columns) / width));
      const at = (y * width + x) * 4;
      sums[cell] += 0.299 * rgba[at] + 0.587 * rgba[at + 1] + 0.114 * rgba[at + 2];
      counts[cell]++;
    }
  }
  const grid = new Uint8Array(columns * rows);
  for (let i = 0; i < grid.length; i++) grid[i] = counts[i] ? Math.round(sums[i] / counts[i]) : 0;
  return grid;
}

/**
 * True when two picture signatures differ by more than the tolerance: one cell by more
 * than `cell`, or all cells together by more than `total`.
 */
export function picturesDiffer(
  a: Uint8Array, b: Uint8Array, tolerance: { cell: number; total: number } = PICTURE_TOLERANCE,
): boolean {
  if (a.length !== b.length) return true;
  let total = 0;
  for (let i = 0; i < a.length; i++) {
    const delta = Math.abs(a[i] - b[i]);
    if (delta > tolerance.cell) return true;
    total += delta;
  }
  return total > tolerance.total;
}
