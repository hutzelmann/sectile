/* The sizes the grid is laid out with, which the styles must stay within. */

export const BREAK_HEIGHT = 20;

/**
 * Height of a card's caption: one row with page label, title and step badge. A small card
 * gets a lower row with smaller type; its title is cut short but stays.
 */
export function captionHeightFor(tileWidth: number, titled: boolean): number {
  return titled && tileWidth >= 132 ? 32 : 26;
}
/** Height of the line the name of a group stands on, above its tiles; lower above small cards. */
export function nameHeightFor(tileWidth: number): number {
  return tileWidth >= 132 ? 20 : 18;
}
/** Radius of the corners at the two ends of a tray. */
export const TRAY_RADIUS = 6;
/** Width below which the name of a group shows no number of slides. */
export const NAME_COUNT_MIN_WIDTH = 120;
/** Heights of heading rows by rank: the divider of a part first, then a chapter, a section, deeper ones. */
export const HEADING_HEIGHTS = [46, 76, 52, 42, 36, 34, 34] as const;
export const DEFAULT_TILE_WIDTH = 220;
/**
 * How much worse tiles that get smaller are than tiles that get larger by the same factor,
 * when a filled row changes width: large slides lose a column rather than shrink.
 */
export const REFIT_SHRINK = 2;
