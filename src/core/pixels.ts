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
