/*
 * The width of the cards and all that changes it: the width asked for, rows filled by whole
 * columns, wheel, pinch, the zoom control of the toolbar and a screen of another density. The
 * space between cards follows from the width.
 */
import { html, type PropertyValues, type ReactiveController, type TemplateResult } from 'lit';
import {
  clampZoom, fillNearest, fills, fitWidth, gapFor, sliderToZoom, snapZoom, zoomRange, zoomToSlider,
} from '../core/zoom.js';
import { icons } from './icons.js';
import { DEFAULT_TILE_WIDTH, REFIT_SHRINK } from './measures.js';
import { drawn, type ViewerParts } from './parts.js';
import {
  ZOOM_FILLS_STORAGE_KEY, pixelRatio, readStoredFlag, readStoredZoom, snapToPixels, storeZoom, touchDistance,
} from './util.js';

export class Zoom implements ReactiveController {
  readonly #parts: ViewerParts;
  readonly state: { tileWidth: number };
  /** The tile width asked for, before it is limited to what the row allows. */
  #wish: number;
  /**
   * True when whole columns filled the row at the wish when it was set: a change of row width
   * then fills the new row. Null until the wish meets a row.
   */
  #fills: boolean | null;
  #chosen: boolean;
  #wishColumns: number | null = null;
  #zooming = false;
  #renderWidth: number;
  #renderTimer = 0;
  #pinch: { distance: number; width: number } | null = null;
  #gestureWidth = 0;
  #ratio = pixelRatio();

  constructor(parts: ViewerParts) {
    this.#parts = parts;
    const stored = readStoredZoom();
    this.#chosen = stored !== null;
    this.#wish = stored ?? DEFAULT_TILE_WIDTH;
    this.#fills = stored === null ? null : readStoredFlag(ZOOM_FILLS_STORAGE_KEY);
    this.#renderWidth = this.#wish;
    this.state = drawn(parts, { tileWidth: this.#wish });
    parts.host.addController(this);
  }

  hostConnected(): void {
    window.addEventListener('resize', this.#onWindowResize);
  }

  hostDisconnected(): void {
    window.removeEventListener('resize', this.#onWindowResize);
    clearTimeout(this.#renderTimer);
    // A width still settling is the width to render at when the element comes back.
    this.#zooming = false;
    this.#renderWidth = this.width;
  }

  /** Width of a card, in CSS pixels. */
  get width(): number {
    return this.state.tileWidth;
  }

  /** The width previews are rendered at: the one shown, once a zoom gesture has settled. */
  get renderWidth(): number {
    return this.#renderWidth;
  }

  /**
   * Space between cards for a card width: in proportion to it, so an overview of small
   * cards is dense and large cards get air. A whole number of device pixels, so cards stay
   * on the pixel grid.
   */
  readonly gapRule = (tileWidth: number): number => {
    const ratio = pixelRatio();
    return Math.round(gapFor(tileWidth, this.#parts.view.state.narrow ? 12 : 24) * ratio) / ratio;
  };

  get gap(): number {
    return this.gapRule(this.width);
  }

  /** Sets the zoom: a tile width in CSS pixels, or a number of columns that fill the row. */
  set(zoom: number | { columns: number }): void {
    if (typeof zoom === 'number') {
      if (Number.isFinite(zoom) && zoom > 0) this.#apply(zoom);
      return;
    }
    const columns = Math.round(zoom.columns);
    if (!Number.isFinite(columns) || columns < 1) return;
    const { rowWidth } = this.#parts.view.state;
    if (rowWidth > 0) this.#apply(fitWidth(columns, rowWidth, this.gapRule));
    else this.#wishColumns = columns; // applied once the width of the row is known
  }

  /** Takes over the `zoom` attribute and a new width of the row, before the grid is laid out. */
  update(changed: PropertyValues, values: ReadonlyMap<string, unknown>): void {
    if (changed.has('zoom')) this.#fromHost();
    if (values.has('rowWidth') && this.#parts.view.state.rowWidth > 0) this.#fitRow(values.get('rowWidth') as number);
    // Outside a zoom gesture the previews are rendered at the size they are shown.
    if (!this.#zooming) this.#renderWidth = this.width;
  }

  /** "Reset settings": the zoom of a first visit, or the host page's. */
  reset(): void {
    const { rowWidth } = this.#parts.view.state;
    this.#chosen = false;
    if (rowWidth > 0) this.#fitRow(rowWidth);
    this.#fromHost();
  }

  #fromHost(): void {
    const { host: { zoom }, view: { state: { rowWidth } } } = this.#parts;
    if (zoom === null || !Number.isFinite(zoom) || zoom <= 0) return;
    this.#chosen = true;
    this.#wish = zoom;
    this.#fills = rowWidth > 0 ? this.#fillsRow(zoom) : null;
    if (rowWidth > 0) this.state.tileWidth = this.#shownWidth();
  }

  #fitRow(previous: number | undefined): void {
    const { rowWidth } = this.#parts.view.state;
    if (this.#wishColumns !== null) {
      this.#chosen = true;
      this.#wish = fitWidth(this.#wishColumns, rowWidth, this.gapRule);
      this.#fills = true;
      this.#wishColumns = null;
    } else if (!this.#chosen) {
      // No zoom level from the host or an earlier visit: whole columns fill the row, as
      // many as come closest to the default width. The tiles the reader then sees are the
      // size later rows come closest to.
      this.#chosen = true;
      this.#wish = fillNearest(DEFAULT_TILE_WIDTH, rowWidth, this.gapRule);
      this.#fills = true;
    }
    // A zoom level set before the row was known fills it or not by this first row.
    this.#fills ??= this.#fillsRow(this.#wish);
    // The wish survives a narrow window or an open panel: the old row brings the tiles back.
    const before = this.width;
    this.state.tileWidth = this.#shownWidth();
    // A refit, not the first row: sharp previews once the width has settled, as after a zoom.
    if (previous !== undefined && previous > 0 && Math.abs(this.width - before) >= 0.01) this.#settle();
  }

  /**
   * The window may have moved to a screen with another pixel density (or the browser zoom
   * changed): sizes snapped to device pixels and the previews then need doing again.
   */
  #onWindowResize = (): void => {
    const ratio = pixelRatio();
    if (ratio === this.#ratio) return;
    this.#ratio = ratio;
    const { view, scroll } = this.#parts;
    if (view.state.rowWidth <= 0) return;
    scroll.holdPlace();
    this.state.tileWidth = this.#shownWidth();
    view.layoutAgain();
  };

  /** True when whole columns of this width, as far as the row allows it, fill the row. */
  #fillsRow(width: number): boolean {
    const { rowWidth } = this.#parts.view.state;
    return fills(clampZoom(width, rowWidth, this.gapRule), rowWidth, this.gapRule);
  }

  /**
   * The tile width shown for the wish in the present row: a filling zoom takes the whole
   * columns nearest the wish, any other the wish as far as the row allows it.
   */
  #shownWidth(): number {
    const { rowWidth } = this.#parts.view.state;
    const width = this.#fills
      ? fillNearest(this.#wish, rowWidth, this.gapRule, REFIT_SHRINK)
      : clampZoom(this.#wish, rowWidth, this.gapRule);
    return snapToPixels(width);
  }

  #apply(width: number, anchorOffset?: number, clientX?: number): void {
    if (!Number.isFinite(width) || width <= 0) return;
    const { view: { state: { rowWidth, viewHeight } }, scroll } = this.#parts;
    if (rowWidth <= 0) {
      this.#chosen = true;
      this.#wish = width;
      this.#fills = null;
      this.state.tileWidth = width;
      return;
    }
    this.#chosen = true;
    const next = clampZoom(width, rowWidth, this.gapRule);
    this.#wish = next;
    this.#fills = fills(next, rowWidth, this.gapRule);
    const snapped = this.#shownWidth();
    if (Math.abs(snapped - this.width) < 0.01) return;
    scroll.show(scroll.anchorAt(anchorOffset ?? viewHeight / 2, clientX));
    this.state.tileWidth = snapped;
    storeZoom(next, this.#fills);
    this.#settle();
  }

  /** Renders sharp previews once the tile width has stayed the same for a moment. */
  #settle(): void {
    this.#zooming = true;
    clearTimeout(this.#renderTimer);
    this.#renderTimer = window.setTimeout(() => {
      this.#zooming = false;
      this.#renderWidth = this.width;
      this.#parts.previews.request();
    }, 180);
  }

  #snap(direction: 'in' | 'out'): void {
    this.#apply(snapZoom(this.width, this.#parts.view.state.rowWidth, this.gapRule, direction));
  }

  /** The keys that zoom; false for any other. */
  key(event: KeyboardEvent): boolean {
    if (event.key === '+' || event.key === '=') this.#apply(this.width * 1.2);
    else if (event.key === '-' || event.key === '_') this.#apply(this.width / 1.2);
    else return false;
    return true;
  }

  /** Zooms by the wheel, a pinch of fingers or of a trackpad over the grid. */
  listen(scroller: HTMLElement): void {
    scroller.addEventListener('wheel', this.#onWheel, { passive: false });
    scroller.addEventListener('touchstart', this.#onTouchStart, { passive: true });
    scroller.addEventListener('touchmove', this.#onTouchMove, { passive: false });
    scroller.addEventListener('touchend', this.#onTouchEnd, { passive: true });
    scroller.addEventListener('touchcancel', this.#onTouchEnd, { passive: true });
    // Safari reports a trackpad pinch as gesture events.
    scroller.addEventListener('gesturestart', this.#onGestureStart as EventListener, { passive: false });
    scroller.addEventListener('gesturechange', this.#onGestureChange as EventListener, { passive: false });
  }

  /** Distance of a point of the window below the top of the grid. */
  #offsetOf(clientY: number): number {
    return clientY - this.#parts.host.renderRoot.querySelector<HTMLElement>('.scroller')!.getBoundingClientRect().top;
  }

  #onWheel = (event: WheelEvent): void => {
    this.#parts.scroll.readerMoved();
    this.#parts.extensions.moved('wheel');
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
    this.#apply(this.width * Math.exp(-delta * 0.004), this.#offsetOf(event.clientY), event.clientX);
  };

  #onTouchStart = (event: TouchEvent): void => {
    this.#parts.scroll.readerMoved();
    if (event.touches.length === 2) {
      this.#pinch = { distance: touchDistance(event.touches), width: this.width };
    }
  };

  #onTouchMove = (event: TouchEvent): void => {
    if (!this.#pinch || event.touches.length !== 2) return;
    event.preventDefault();
    const [a, b] = [event.touches[0], event.touches[1]];
    const scale = touchDistance(event.touches) / Math.max(1, this.#pinch.distance);
    this.#apply(this.#pinch.width * scale, this.#offsetOf((a.clientY + b.clientY) / 2), (a.clientX + b.clientX) / 2);
  };

  #onTouchEnd = (event: TouchEvent): void => {
    if (event.touches.length < 2) this.#pinch = null;
  };

  #onGestureStart = (event: Event): void => {
    event.preventDefault();
    this.#gestureWidth = this.width;
  };

  #onGestureChange = (event: Event & { scale?: number; clientX?: number; clientY?: number }): void => {
    event.preventDefault();
    if (this.#pinch) return;
    const offset = event.clientY !== undefined ? this.#offsetOf(event.clientY) : undefined;
    this.#apply(this.#gestureWidth * (event.scale ?? 1), offset, event.clientX);
  };

  /** The zoom control of the toolbar; `ready` once the grid is laid out. */
  control(ready: boolean): TemplateResult {
    const range = zoomRange(Math.max(1, this.#parts.view.state.rowWidth), this.gapRule);
    return html`
          <div class="zoom">
            <button class="tool" aria-label="Zoom out" title="Zoom out to the next full row" data-testid="zoom-out"
              ?disabled=${!ready || this.width <= range.min + 1} @click=${() => this.#snap('out')}>
              ${icons.minus}
            </button>
            <input type="range" min="0" max="1" step="0.001" aria-label="Zoom" data-testid="zoom-slider"
              .value=${String(zoomToSlider(Math.max(range.min, this.width), range))} ?disabled=${!ready}
              @input=${(event: Event) =>
                this.#apply(sliderToZoom(Number((event.target as HTMLInputElement).value), range))} />
            <button class="tool" aria-label="Zoom in" title="Zoom in to the next full row" data-testid="zoom-in"
              ?disabled=${!ready || this.width >= range.max - 1} @click=${() => this.#snap('in')}>
              ${icons.plus}
            </button>
          </div>`;
  }
}
