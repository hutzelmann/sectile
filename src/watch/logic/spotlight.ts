/**
 * Where a slide differs from its earlier version, as an outside tool found it. The viewer
 * does not look for these places itself; a host that has such a tool hands them over (see
 * `SectileViewer.spotlight`), and the lightbox dims everything else.
 */

/** A box on a page in PDF points, from the top left corner: left, top, right, bottom. */
export type SpotlightBox = readonly [number, number, number, number];

/** One version of the slide: what to light on its page. */
export interface SpotlightSide {
  /** Places that changed; they stay as bright as rendered. */
  boxes: readonly SpotlightBox[];
  /** Places whose content is the same but moved; they are lit half. */
  moved: readonly SpotlightBox[];
  /** Remarks of the tool, such as "(only moved)" or "(no change found)". */
  notes: readonly string[];
  /** True when most of the page changed, or the page has no counterpart: nothing is dimmed. */
  whole: boolean;
}

export interface SpotlightRegions {
  before: SpotlightSide;
  after: SpotlightSide;
}

/** Which pages (0-based) to compare: the one shown and the one of the earlier version. */
export interface SpotlightRequest {
  page: number;
  basePage: number;
}

export type SpotlightProvider = (request: SpotlightRequest) => Promise<SpotlightRegions | null>;

/** Brightness of what did not change, of the full brightness. */
export const SPOTLIGHT_DIM = 0.55;
/** The lit area reaches this far around a change, in points, with a soft edge of this width. */
export const SPOTLIGHT_GROW = 24;
export const SPOTLIGHT_SOFT = 6;
/** The same for what only moved, lit half. */
export const SPOTLIGHT_MOVED_GROW = 8;
export const SPOTLIGHT_MOVED_SOFT = 3;
export const SPOTLIGHT_MOVED_LEVEL = 0.5;

const isBox = (value: unknown): value is SpotlightBox =>
  Array.isArray(value) && value.length === 4 && value.every((n) => typeof n === 'number' && Number.isFinite(n));

/**
 * Reads the answer of a regions tool for one page on each side (the format of the
 * `regions` command of a spotlight script: per side `notes` and `pages` with `boxes`,
 * `moved`, `mostly`, `extra`). Null when the answer has another shape.
 */
export function readSpotlight(answer: unknown): SpotlightRegions | null {
  const side = (value: unknown): SpotlightSide | null => {
    if (typeof value !== 'object' || value === null) return null;
    const { notes, pages } = value as { notes?: unknown; pages?: unknown };
    const page = Array.isArray(pages) && pages.length === 1 ? (pages[0] as Record<string, unknown>) : null;
    if (!page || typeof page !== 'object') return null;
    const boxes = Array.isArray(page.boxes) ? page.boxes.filter(isBox) : [];
    const moved = Array.isArray(page.moved) ? page.moved.filter(isBox) : [];
    return {
      boxes, moved,
      notes: Array.isArray(notes) ? notes.filter((note): note is string => typeof note === 'string') : [],
      whole: page.mostly === true || page.extra === true,
    };
  };
  if (typeof answer !== 'object' || answer === null) return null;
  const before = side((answer as { before?: unknown }).before);
  const after = side((answer as { after?: unknown }).after);
  return before && after ? { before, after } : null;
}
