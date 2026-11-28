/**
 * Which slide of a folded group goes on top of its pile: the one that shows the most
 * picture, if it shows clearly more than the first. Pure: works on picture signatures.
 */

/** A cell of a picture signature counts as picture when its brightness is this far from the background's, of 255. */
export const PICTURE_CELL = 32;
/** How much more picture another slide must show than the first to take its place on the pile. */
export const COVER_MARGIN = 0.1;
/** Slides within this of the most picture count as showing the most; the earliest of them is taken. */
export const COVER_NEAR = 0.05;

/**
 * How much picture a slide shows: the share of the cells of its picture signature that
 * differ from the background, which is the median cell. Near 0 for an empty slide and for
 * text on a plain ground, also a dark one; towards 1 for a photograph over the whole slide.
 * 0 without a signature.
 */
export function pictureShare(signature: ArrayLike<number> | null | undefined): number {
  if (!signature || signature.length === 0) return 0;
  const sorted = Array.from(signature).sort((a, b) => a - b);
  const background = sorted[sorted.length >> 1];
  let picture = 0;
  for (let i = 0; i < signature.length; i++) if (Math.abs(signature[i] - background) > PICTURE_CELL) picture++;
  return picture / signature.length;
}

/**
 * The slide of a group for the top of its pile, as an index into `shares` (one per slide,
 * in order, see {@link pictureShare}): the first, unless another shows more picture by
 * `COVER_MARGIN` or more; then the earliest of those within `COVER_NEAR` of the most.
 */
export function coverOf(shares: readonly number[]): number {
  if (shares.length === 0) return 0;
  const most = Math.max(...shares);
  // Shares are fractions of a small grid; a hair below the margin by rounding still counts.
  if (most - shares[0] < COVER_MARGIN - 1e-9) return 0;
  return shares.findIndex((share) => share >= most - COVER_NEAR - 1e-9);
}
