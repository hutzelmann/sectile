/*
 * The grid as it lies on the screen: its measures, the layout computed for them, and which part
 * of that is in view.
 */
import type { ReactiveController } from 'lit';
import { computeLayout, rowAt, rowOwner, type Layout, type Row } from '../core/layout.js';
import { headingPath, type DocumentModel, type Heading } from '../core/model.js';
import { visibleHeadings } from '../core/search.js';
import { BREAK_HEIGHT, HEADING_HEIGHTS, captionHeightFor, nameHeightFor } from './measures.js';
import { drawn, type ViewerParts } from './parts.js';
import { Rest } from './rest.js';
import { contentRow, pixelRatio } from './util.js';

export class GridView implements ReactiveController {
  readonly #parts: ViewerParts;
  readonly state: {
    /** Width of a row of cards and height of the grid in view, as last measured; 0 before. */
    rowWidth: number;
    viewHeight: number;
    /** The element is as narrow as a phone. */
    narrow: boolean;
  };
  #layout: Layout | null = null;
  #shown: Set<number> | null = null;
  /** True when slides have titles or may get some read from them; cards then get room for them. */
  #titled = false;
  #resize: ResizeObserver | null = null;
  /** Distance of the grid from the top of the element, as last measured. */
  #gridOffset: number | null = null;
  /** Whether the host page has put the element to rest; the grid then keeps the measures it has. */
  readonly rest: Rest;

  constructor(parts: ViewerParts) {
    this.#parts = parts;
    this.rest = new Rest(parts);
    this.state = drawn(parts, { rowWidth: 0, viewHeight: 0, narrow: false });
    parts.host.addController(this);
  }

  hostConnected(): void {
    // Put back what disconnecting took away when the element is moved or re-added.
    if (!this.#parts.host.hasUpdated) return;
    this.observe();
    this.measure();
  }

  hostDisconnected(): void {
    this.#resize?.disconnect();
    this.#resize = null;
  }

  get scroller(): HTMLElement | null {
    return this.#parts.host.renderRoot.querySelector<HTMLElement>('.scroller');
  }

  /** Measures anew whenever the grid or the element changes its size. */
  observe(): void {
    const scroller = this.scroller;
    if (!scroller || this.#resize) return;
    this.#resize = new ResizeObserver(() => this.measure());
    this.#resize.observe(scroller);
    this.#resize.observe(this.#parts.host);
  }

  /** The grid as laid out; null before it is. */
  get layout(): Layout | null {
    return this.#layout;
  }

  /** Headings in the grid under a search; null without one. */
  get shown(): ReadonlySet<number> | null {
    return this.#shown;
  }

  /** Takes what the cards need to know of a new reading of the PDF. */
  adopt(model: DocumentModel): void {
    // Decided now and not again when titles are read from the slides: the grid must not move.
    this.#titled = model.frames.some((frame) => frame.title !== null)
      || (!this.#parts.host.noReadTitles && (this.#parts.previews.source?.aspect ?? 1) < 1);
  }

  /** Forgets the layout: it is for another PDF. */
  drop(): void {
    this.#layout = null;
  }

  /** The measures behind the layout changed. */
  layoutAgain(): void {
    this.drop();
    this.#parts.host.requestUpdate();
  }

  measure(): void {
    const scroller = this.scroller;
    // At rest the element may have no box: what it measured before holds.
    if (!scroller || this.rest.on) return;
    const narrow = this.#parts.host.clientWidth < 640;
    if (narrow !== this.state.narrow) {
      const map = this.#parts.map.shown;
      this.state.narrow = narrow;
      // Measure again once the map is gone; the width of the rows depends on it.
      if (map) return;
    }
    const padding = narrow ? 12 : 20;
    const rowWidth = Math.max(0, scroller.clientWidth - 2 * padding);
    if (Math.abs(rowWidth - this.state.rowWidth) >= 1) {
      this.#parts.scroll.holdPlace();
      this.state.rowWidth = rowWidth;
    }
    if (scroller.clientHeight !== this.state.viewHeight) this.state.viewHeight = scroller.clientHeight;
    this.#parts.toolbar.checkWrap();
    // A bar above the grid that grows or shrinks (the changes bar taking a second line)
    // pushes the grid down or up. Scroll by as much, so the slides stay where they are on
    // the screen. At the very top there is nothing to hold.
    const offset = scroller.getBoundingClientRect().top - this.#parts.host.getBoundingClientRect().top;
    const shift = this.#gridOffset === null ? 0 : offset - this.#gridOffset;
    this.#gridOffset = offset;
    this.#parts.scroll.pushedBy(shift);
  }

  /** True while the layout holds every page: without a filter, or with the pages not found greyed. */
  #whole = false;

  /**
   * Lays the grid out anew where what it depends on changed; true when it did. Where only the
   * matches changed and the grid holds every page anyway, greyed or not, no row moves.
   */
  update(has: (key: string) => boolean, refiltered: boolean): boolean {
    const keys = ['model', 'tileWidth', 'rowWidth', 'collapsed', 'piled', 'unfolded', 'overlays', 'emptySections', 'unmatched'];
    const other = !this.#layout || keys.some(has);
    if (!other && !refiltered && !has('matches')) return false;
    const model = this.#parts.document.model;
    if (!other && model && this.#whole && this.#parts.search.laid === null) {
      this.#shown = visibleHeadings(model, this.#parts.search.matches);
      return false;
    }
    this.relayout();
    return true;
  }

  relayout(): void {
    const model = this.#parts.document.model;
    if (!model || !this.#parts.previews.source || this.state.rowWidth <= 0) {
      this.#layout = null;
      return;
    }
    this.#shown = visibleHeadings(model, this.#parts.search.matches);
    this.#whole = this.#parts.search.laid === null;
    this.#layout = this.computeLayout(this.#parts.search.laid);
  }

  /** The grid as it is laid out for these matches; `null` lays out the whole deck. */
  computeLayout(matches: ReadonlySet<number> | null): Layout {
    return computeLayout({
      model: this.#parts.document.model!,
      rowWidth: this.state.rowWidth,
      tileWidth: this.#parts.zoom.width,
      gap: this.#parts.zoom.gap,
      aspect: this.#parts.previews.source?.aspect ?? 0.5625,
      imageHeight: this.imageHeight,
      captionHeight: this.captionHeight,
      headingHeights: HEADING_HEIGHTS,
      breakHeight: BREAK_HEIGHT,
      laneHeight: this.trayReach + nameHeightFor(this.#parts.zoom.width),
      lanePull: this.trayReach,
      tabLane: this.tabLane,
      folders: true,
      collapsed: this.#parts.folds.state.collapsed,
      piled: this.#parts.folds.state.piled,
      unfolded: this.#parts.folds.state.unfolded,
      expandAll: this.#parts.host.overlays === 'expand',
      matches,
      shownHeadings: matches ? this.#shown : null,
      keepEmptySections: this.#parts.host.emptySections === 'keep',
    });
  }

  get contentHeight(): number {
    return (this.#layout?.height ?? 0) + 2 * this.padding;
  }

  /** Chapter backgrounds that reach into the rendered part of the grid. */
  visibleBands(): Layout['bands'] {
    const layout = this.#layout;
    if (!layout) return [];
    const buffer = Math.max(200, this.state.viewHeight * 0.75);
    const top = this.#parts.scroll.top - this.padding - buffer;
    const bottom = this.#parts.scroll.top - this.padding + this.state.viewHeight + buffer;
    return layout.bands.filter((band) => band.top < bottom && band.top + band.height > top);
  }

  visibleRows(): { rows: Row[]; first: number; last: number } {
    const layout = this.#layout;
    if (!layout || layout.rows.length === 0) return { rows: [], first: 0, last: -1 };
    const buffer = Math.max(200, this.state.viewHeight * 0.75);
    const top = this.#parts.scroll.top - this.padding;
    const first = rowAt(layout.rows, top - buffer);
    const last = rowAt(layout.rows, top + this.state.viewHeight + buffer);
    const rows = layout.rows.slice(first, last + 1);
    // The row of the page the keys stand on is drawn also out of view: Tab finds its page there.
    const pinned = this.#parts.selection.keys.pinned;
    const at = pinned === null ? -1 : layout.rowOfFrame[pinned];
    if (at >= 0 && at < first) rows.unshift(layout.rows[at]);
    if (at > last) rows.push(layout.rows[at]);
    return { rows, first, last };
  }

  /** Tiles start at the left edge, in line with the headings. */
  rowInset(_layout: Layout): number {
    return 0;
  }

  /**
   * Height of the slide picture on a card, in CSS pixels: exactly the height of the rendered
   * preview, so that the browser shows it pixel for pixel and does not resample it.
   */
  get imageHeight(): number {
    const ratio = pixelRatio();
    return Math.max(1, Math.round(this.#parts.zoom.width * ratio * (this.#parts.previews.source?.aspect ?? 0.5625))) / ratio;
  }

  get captionHeight(): number {
    return captionHeightFor(this.#parts.zoom.width, this.#titled);
  }

  get padding(): number {
    return this.state.narrow ? 12 : 20;
  }

  /**
   * How far a tray reaches beyond its tiles, on every side: three eighths of the space
   * between tiles. Two trays side by side, or one above the other, so leave a quarter of
   * that space between them, the same across and down (4 px of 16, never less than 2).
   */
  get trayReach(): number {
    return Math.max(1, Math.floor((this.#parts.zoom.gap * 3) / 8));
  }

  /** Height of the tab of a folder, above the folder's reach. */
  get tabHeight(): number {
    return this.trayReach + 1;
  }

  /**
   * Height of the lane above a row whose pile without a name needs room for its folder's tab
   * and no names: the tab and the reach above the pile, less the 7 px a heading's button
   * leaves free above the bottom of its row, and 2 px to spare.
   */
  get tabLane(): number {
    return Math.max(0, this.trayReach + this.tabHeight + 2 - 7);
  }

  /** Heading path of the first thing visible in the grid. */
  crumbs(): Heading[] {
    const layout = this.#layout;
    if (!layout || layout.rows.length === 0) return [];
    const aimed = this.#parts.scroll.aimed;
    const chosen = aimed === null ? null : this.#parts.document.model?.headings[aimed];
    if (chosen && layout.rowOfHeading[chosen.id] >= 0) return headingPath(chosen);
    const row = contentRow(layout.rows, rowAt(layout.rows, this.#parts.scroll.top - this.padding + 12));
    if (!row) return [];
    return headingPath(rowOwner(row));
  }
}
