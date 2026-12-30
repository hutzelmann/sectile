/**
 * Where a page differs from its earlier version, as the lightbox lights it: everything else is
 * dimmed. It comes from a difftych result.
 */

/** A box on a page in PDF points, from the top left corner: left, top, right, bottom. */
export type SpotlightBox = readonly [number, number, number, number];

/** One version of the slide: what to light on its page. */
export interface SpotlightSide {
  /** Places that changed; they stay as bright as rendered. */
  boxes: readonly SpotlightBox[];
  /** Places whose content is the same but moved; they are lit half. */
  moved: readonly SpotlightBox[];
  /** Remarks on the page, such as "(renumbered)". */
  notes: readonly string[];
  /** True when most of the page changed, or the page has no counterpart: nothing is dimmed. */
  whole: boolean;
}

export interface SpotlightRegions {
  before: SpotlightSide;
  after: SpotlightSide;
}

/** Brightness of what did not change, of the full brightness. */
export const SPOTLIGHT_DIM = 0.55;
/** The lit area reaches this far around a change, in points, with a soft edge of this width. */
export const SPOTLIGHT_GROW = 24;
export const SPOTLIGHT_SOFT = 6;
/** The same for what only moved, lit half. */
export const SPOTLIGHT_MOVED_GROW = 8;
export const SPOTLIGHT_MOVED_SOFT = 3;
export const SPOTLIGHT_MOVED_LEVEL = 0.5;
