import { LitElement, html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { guard } from 'lit/directives/guard.js';
import { repeat } from 'lit/directives/repeat.js';
import { GlobalWorkerOptions, getDocument, type PDFDocumentLoadingTask, type PDFDocumentProxy } from 'pdfjs-dist';
import {
  buildModel, findFrameByLabel, headingPath, outlinePrefix, resolveLeafMode,
  type DocumentModel, type Frame, type Heading, type LeafBookmarks,
} from '../core/model.js';
import { computeLayout, rowAt, type Layout, type Row, type TileSpec } from '../core/layout.js';
import { SearchIndex, visibleHeadings } from '../core/search.js';
import { clampZoom, fitWidth, sliderToZoom, snapZoom, zoomRange, zoomToSlider } from '../core/zoom.js';
import { hashToLabel, labelToHash } from '../core/fileparam.js';
import { readSkeleton, resolveOutline, type PdfDocumentLike } from '../pdf/load.js';
import { extractFrameText } from '../pdf/text.js';
import { PdfThumbnailSource, type Thumbnail, type ThumbnailSource } from '../pdf/thumbs.js';
import { icons } from './icons.js';
import { theme } from './theme.js';
import { viewerStyles } from './viewer.styles.js';
import './lightbox.js';
import type { LightboxPosition } from './lightbox.js';

const CAPTION_HEIGHT = 24;
const BREAK_HEIGHT = 14;
const HEADING_HEIGHTS = [50, 42, 36, 32, 30, 30] as const;
const DEFAULT_TILE_WIDTH = 220;
const ZOOM_STORAGE_KEY = 'sectile.zoom';

/** Detail of the `select` event: the slide the reader activated. */
export interface SelectDetail {
  /** Index of the frame in the document model. */
  frameIndex: number;
  /** Overlay step, 0-based. */
  step: number;
  /** 0-based page index in the PDF. */
  pageIndex: number;
  /** PDF page label of the slide. */
  pageLabel: string;
  title: string | null;
}

/** Detail of the `loaded` and `ready` events. */
export interface ReadyDetail {
  title: string | null;
  frames: number;
  pages: number;
  model: DocumentModel;
}

/** Detail of the `filter` event. */
export interface FilterDetail {
  query: string;
  /** Number of frames shown. */
  count: number;
  total: number;
}

type Pending =
  | { kind: 'frame'; id: number; align: 'reveal' | 'anchor'; focus?: boolean; fraction?: number; offset?: number }
  | { kind: 'heading'; id: number; align: 'top' | 'anchor'; fraction?: number; offset?: number };

/**
 * `<sectile-viewer src="deck.pdf">` shows a PDF as a zoomable grid of slide previews with
 * the PDF's sections as headings.
 *
 * @fires loaded - The slides are known and shown; headings may still follow. Detail: {@link ReadyDetail}.
 * @fires ready - The whole structure of the PDF is available. Detail: {@link ReadyDetail}.
 * @fires select - A slide was activated; cancel it to keep the lightbox closed. Detail: {@link SelectDetail}.
 * @fires filter - The search result changed. Detail: {@link FilterDetail}.
 */
export class SectileViewer extends LitElement {
  static properties = {
    src: { type: String },
    leafBookmarks: { type: String, attribute: 'leaf-bookmarks' },
    overlays: { type: String },
    zoom: { type: Number },
    deepLinks: { type: Boolean, attribute: 'deep-links' },
    workerSrc: { type: String, attribute: 'worker-src' },
    noDownload: { type: Boolean, attribute: 'no-download' },
    _status: { state: true },
    _error: { state: true },
    _loadProgress: { state: true },
    _model: { state: true },
    _tileWidth: { state: true },
    _rowWidth: { state: true },
    _viewHeight: { state: true },
    _scrollTop: { state: true },
    _collapsed: { state: true },
    _unfolded: { state: true },
    _query: { state: true },
    _matches: { state: true },
    _indexProgress: { state: true },
    _structure: { state: true },
    _tocOpen: { state: true },
    _lightbox: { state: true },
    _marked: { state: true },
    _note: { state: true },
    _narrow: { state: true },
  };

  /** URL of the PDF. */
  declare src: string | null;
  /** How bookmarks without children are shown: `auto`, `title` or `heading`. */
  declare leafBookmarks: LeafBookmarks;
  /** `collapse` shows one tile per frame, `expand` one tile per page. */
  declare overlays: 'collapse' | 'expand';
  /** Tile width in CSS pixels. Without it, the last zoom level of this browser is used. */
  declare zoom: number | null;
  /** Read the slide to show from the page address (`#p=<label>`) and offer to copy links. */
  declare deepLinks: boolean;
  /** URL of the PDF.js worker script. Defaults to `pdf.worker.js` beside the script. */
  declare workerSrc: string | null;
  /** Hide the download button. */
  declare noDownload: boolean;

  declare _status: 'idle' | 'loading' | 'ready' | 'error';
  declare _error: string;
  declare _loadProgress: number | null;
  declare _model: DocumentModel | null;
  declare _tileWidth: number;
  declare _rowWidth: number;
  declare _viewHeight: number;
  declare _scrollTop: number;
  declare _collapsed: ReadonlySet<number>;
  declare _unfolded: ReadonlySet<number>;
  declare _query: string;
  declare _matches: Set<number> | null;
  declare _indexProgress: number;
  /** Share of the outline whose targets are known, 0..1. Headings appear as it grows. */
  declare _structure: number;
  declare _tocOpen: boolean;
  declare _lightbox: LightboxPosition | null;
  declare _marked: number | null;
  declare _note: string;
  declare _narrow: boolean;

  #loadId = 0;
  #task: PDFDocumentLoadingTask | null = null;
  #doc: PDFDocumentProxy | null = null;
  #thumbs: ThumbnailSource | null = null;
  #index: SearchIndex | null = null;
  #layout: Layout | null = null;
  #shown: Set<number> | null = null;
  #pending: Pending | null = null;
  #resize: ResizeObserver | null = null;
  #scrollFrame = 0;
  #paintFrame = 0;
  #renderWidth = DEFAULT_TILE_WIDTH;
  #renderTimer = 0;
  #queryTimer = 0;
  #noteTimer = 0;
  #painted = new WeakMap<HTMLCanvasElement, { thumbnail: Thumbnail; page: number }>();
  #pinch: { distance: number; width: number } | null = null;
  #gestureWidth = 0;
  #lastIndexUpdate = 0;

  constructor() {
    super();
    this.src = null;
    this.leafBookmarks = 'auto';
    this.overlays = 'collapse';
    this.zoom = null;
    this.deepLinks = false;
    this.workerSrc = null;
    this.noDownload = false;
    this._status = 'idle';
    this._error = '';
    this._loadProgress = null;
    this._model = null;
    const stored = readStoredZoom();
    this.#zoomChosen = stored !== null;
    this.#wish = stored ?? DEFAULT_TILE_WIDTH;
    this._tileWidth = this.#wish;
    this.#renderWidth = this._tileWidth;
    this._rowWidth = 0;
    this._viewHeight = 0;
    this._scrollTop = 0;
    this._collapsed = new Set();
    this._unfolded = new Set();
    this._query = '';
    this._matches = null;
    this._indexProgress = 0;
    this._structure = 1;
    this._tocOpen = false;
    this._lightbox = null;
    this._marked = null;
    this._note = '';
    this._narrow = false;
  }

  // ---------------------------------------------------------------- public API

  /** The document model, once `ready` has fired. */
  get model(): DocumentModel | null {
    return this._model;
  }

  /** Scrolls to the slide with this page label and marks it. Returns false when there is none. */
  goTo(pageLabel: string): boolean {
    const frame = this._model ? findFrameByLabel(this._model, pageLabel) : null;
    if (!frame) return false;
    this.#reveal(frame.index, { mark: true });
    return true;
  }

  /** Sets the zoom: a tile width in CSS pixels, or a number of columns that fill the row. */
  setZoom(zoom: number | { columns: number }): void {
    if (typeof zoom === 'number') {
      if (Number.isFinite(zoom) && zoom > 0) this.#applyZoom(zoom);
      return;
    }
    const columns = Math.round(zoom.columns);
    if (!Number.isFinite(columns) || columns < 1) return;
    if (this._rowWidth > 0) this.#applyZoom(fitWidth(columns, this._rowWidth, this.#gap));
    else this.#wishColumns = columns; // applied once the width of the row is known
  }

  /** Moves keyboard focus into the grid, so that the zoom and search keys work. */
  focus(options?: FocusOptions): void {
    const scroller = this.#scroller;
    if (scroller) scroller.focus(options);
    else super.focus(options);
  }

  /** Opens the lightbox on a slide, without firing `select`. */
  open(pageLabel: string, step?: number): boolean {
    const frame = this._model ? findFrameByLabel(this._model, pageLabel) : null;
    if (!frame) return false;
    const last = frame.pages.length - 1;
    this._lightbox = { frame: frame.index, step: Math.min(last, Math.max(0, step ?? last)) };
    return true;
  }

  /** Closes the lightbox. */
  close(): void {
    this.#closeLightbox();
  }

  /** Sets the search query, as if typed into the search box. */
  search(query: string): void {
    this._query = query;
    this.#runQuery();
  }

  // ---------------------------------------------------------------- lifecycle

  connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('hashchange', this.#onHashChange);
    // Put back what disconnecting took away when the element is moved or re-added.
    if (this.hasUpdated) {
      this.#observe();
      this.#measure();
      void this.#load();
    }
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('hashchange', this.#onHashChange);
    this.#resize?.disconnect();
    this.#resize = null;
    cancelAnimationFrame(this.#scrollFrame);
    cancelAnimationFrame(this.#paintFrame);
    clearTimeout(this.#renderTimer);
    clearTimeout(this.#queryTimer);
    clearTimeout(this.#noteTimer);
    this.#scrollFrame = 0;
    this.#paintFrame = 0;
    this._lightbox = null;
    this.#unload();
  }

  #observe(): void {
    const scroller = this.#scroller;
    if (!scroller || this.#resize) return;
    this.#resize = new ResizeObserver(() => this.#measure());
    this.#resize.observe(scroller);
    this.#resize.observe(this);
  }

  protected firstUpdated(): void {
    const scroller = this.#scroller!;
    this.#observe();
    scroller.addEventListener('wheel', this.#onWheel, { passive: false });
    scroller.addEventListener('touchstart', this.#onTouchStart, { passive: true });
    scroller.addEventListener('touchmove', this.#onTouchMove, { passive: false });
    scroller.addEventListener('touchend', this.#onTouchEnd, { passive: true });
    scroller.addEventListener('touchcancel', this.#onTouchEnd, { passive: true });
    // Safari reports a trackpad pinch as gesture events.
    scroller.addEventListener('gesturestart', this.#onGestureStart as EventListener, { passive: false });
    scroller.addEventListener('gesturechange', this.#onGestureChange as EventListener, { passive: false });
    this.#measure();
  }

  protected willUpdate(changed: PropertyValues): void {
    if (changed.has('src') || changed.has('workerSrc')) void this.#load();
    if (changed.has('leafBookmarks') && this.#doc && !changed.has('src')) void this.#load();
    // A scroll the reader made since the last scroll event must not be undone below.
    if (!this.#scrollOwned && !this.#pending) this.#syncScroll();

    if (changed.has('zoom') && this.zoom !== null && Number.isFinite(this.zoom) && this.zoom > 0) {
      this.#zoomChosen = true;
      this.#wish = this.zoom;
      if (this._rowWidth > 0) this._tileWidth = clampZoom(this.zoom, this._rowWidth, this.#gap);
    }
    if (changed.has('_rowWidth') && this._rowWidth > 0) {
      if (this.#wishColumns !== null) {
        this.#zoomChosen = true;
        this.#wish = fitWidth(this.#wishColumns, this._rowWidth, this.#gap);
        this.#wishColumns = null;
      } else if (!this.#zoomChosen) {
        // No zoom level from the host or an earlier visit: fill the row with whole columns.
        this.#zoomChosen = true;
        const columns = Math.max(1, Math.round((this._rowWidth + this.#gap) / (DEFAULT_TILE_WIDTH + this.#gap)));
        this.#wish = fitWidth(columns, this._rowWidth, this.#gap);
      }
      // The wish survives a narrow window: widening it again brings the tiles back.
      this._tileWidth = clampZoom(this.#wish, this._rowWidth, this.#gap);
    }
    // Outside a zoom gesture the previews are rendered at the size they are shown.
    if (!this.#zooming) this.#renderWidth = this._tileWidth;

    // Re-rendering rows can move the focused control in the DOM, which makes it lose focus.
    const active = (this.renderRoot as ShadowRoot).activeElement;
    this.#focusKey = active?.getAttribute('data-fk') ?? null;

    const layoutKeys = ['_model', '_tileWidth', '_rowWidth', '_collapsed', '_unfolded', '_matches', 'overlays'];
    if (!this.#layout || layoutKeys.some((key) => changed.has(key))) this.#relayout();
    this.#applyPending();
  }

  protected updated(): void {
    const scroller = this.#scroller;
    if (scroller && this.#scrollOwned) {
      this.#scrollOwned = false;
      if (Math.abs(scroller.scrollTop - this._scrollTop) > 0.5) scroller.scrollTop = this._scrollTop;
    }
    this.#requestThumbnails();
    this.#paint();
    if (this.#focusKey !== null && !(this.renderRoot as ShadowRoot).activeElement) {
      this.renderRoot.querySelector<HTMLElement>(`[data-fk="${this.#focusKey}"]`)?.focus({ preventScroll: true });
    }
    if (this.#focusFrame !== null) {
      const frame = this.#focusFrame;
      this.#focusFrame = null;
      // Closing the dialog restores focus to where it was before; move it afterwards.
      const lightbox = this.renderRoot.querySelector('sectile-lightbox');
      void (lightbox?.updateComplete ?? Promise.resolve()).then(() => {
        this.renderRoot.querySelector<HTMLElement>(`.tile[data-frame="${frame}"] .thumb`)?.focus({ preventScroll: true });
      });
    }
  }

  #focusFrame: number | null = null;
  #focusKey: string | null = null;
  #zoomChosen = false;
  /** The tile width asked for, before it is limited to what the row allows. */
  #wish = DEFAULT_TILE_WIDTH;
  #wishColumns: number | null = null;
  #zooming = false;
  /** True when `_scrollTop` was set by the viewer and must be written to the grid. */
  #scrollOwned = false;
  #lastQuery = '';

  #setScroll(top: number): void {
    this._scrollTop = top;
    this.#scrollOwned = true;
  }

  get #scroller(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>('.scroller');
  }

  get #gap(): number {
    return this._narrow ? 8 : 12;
  }

  get #padding(): number {
    return this._narrow ? 8 : 16;
  }

  // ---------------------------------------------------------------- loading

  #unload(): void {
    this.#loadId++;
    this.#thumbs?.destroy();
    this.#thumbs = null;
    this.#index = null;
    this.#doc = null;
    const task = this.#task;
    this.#task = null;
    if (task) void task.destroy().catch(() => {});
  }

  async #load(): Promise<void> {
    this.#unload();
    const id = this.#loadId;
    this._model = null;
    this._matches = null;
    this._query = '';
    this._lightbox = null;
    this._marked = null;
    this._collapsed = new Set();
    this._unfolded = new Set();
    this.#setScroll(0);
    this.#pending = null;
    this.#lastQuery = '';
    this._indexProgress = 0;
    this._structure = 1;
    this.#layout = null;
    if (!this.src) {
      this._status = 'idle';
      return;
    }
    this._status = 'loading';
    this._loadProgress = null;
    try {
      const base = scriptBase();
      if (this.workerSrc) GlobalWorkerOptions.workerSrc = this.workerSrc;
      else if (!GlobalWorkerOptions.workerSrc) GlobalWorkerOptions.workerSrc = resolveAsset(base, 'pdf.worker.js');
      const task = getDocument({
        url: new URL(this.src, document.baseURI).href,
        wasmUrl: resolveAsset(base, 'wasm/'),
        standardFontDataUrl: resolveAsset(base, 'standard_fonts/'),
        iccUrl: resolveAsset(base, 'iccs/'),
        // 64 KiB ranges. Measured through Moodle on a slow line: larger ranges fetch much that
        // the running download delivers anyway and delay the headings.
        rangeChunkSize: 65536,
      });
      this.#task = task;
      task.onProgress = ({ loaded, total }: { loaded: number; total: number }) => {
        if (id === this.#loadId && total > 0) this._loadProgress = Math.min(1, loaded / total);
      };
      const doc = await task.promise;
      if (id !== this.#loadId) return;
      const pdf = doc as unknown as PdfDocumentLike;
      const { raw, skeleton } = await readSkeleton(pdf);
      const thumbs = await PdfThumbnailSource.create(doc);
      if (id !== this.#loadId) {
        thumbs.destroy();
        return;
      }
      this.#doc = doc;
      this.#thumbs = thumbs;
      thumbs.onReady = () => this.#schedulePaint();

      // Slides first: frames need only the page labels. The headings follow as the targets
      // of the bookmarks become known, which in a large file takes most of the download.
      const frameCount = buildModel({ ...raw, outline: [] }).frames.length;
      const leafBookmarks = resolveLeafMode(raw, frameCount, this.leafBookmarks);
      const total = skeleton.flat.length;
      const show = (resolved: number) => {
        const outline = resolved >= total ? raw.outline : outlinePrefix(raw.outline, resolved);
        const model = buildModel({ ...raw, outline }, { leafBookmarks });
        if (this._model) this.#pending ??= this.#anchorAt(0);
        this._model = model;
        this.#index = new SearchIndex(model);
        this._structure = total === 0 ? 1 : resolved / total;
        if (this._query.trim() !== '') this.#runQuery();
      };
      show(0);
      this._status = 'ready';
      this.dispatchEvent(new CustomEvent<ReadyDetail>('loaded', {
        detail: { title: raw.title, frames: frameCount, pages: raw.numPages, model: this._model! },
        bubbles: true, composed: true,
      }));
      if (this.deepLinks) this.#applyHash();

      let shownAt = performance.now();
      await resolveOutline(pdf, skeleton, (resolved) => {
        if (id !== this.#loadId || resolved >= total) return;
        const now = performance.now();
        if (now - shownAt < 300) return;
        shownAt = now;
        show(resolved);
      }, () => id !== this.#loadId);
      if (id !== this.#loadId) return;
      show(total);
      const model = this._model!;
      this.dispatchEvent(new CustomEvent<ReadyDetail>('ready', {
        detail: { title: model.title, frames: model.frames.length, pages: model.numPages, model },
        bubbles: true, composed: true,
      }));
      void this.#indexText(id, doc, model);
    } catch (error) {
      if (id !== this.#loadId) return;
      this.#unload();
      this._model = null;
      this._status = 'error';
      this._error = error instanceof Error ? error.message : String(error);
    }
  }

  /** Reads the slide text in the background, giving way to preview rendering. */
  async #indexText(id: number, doc: PDFDocumentProxy, model: DocumentModel): Promise<void> {
    if (model.frames.length === 0) this._indexProgress = 1;
    for (const frame of model.frames) {
      if (id !== this.#loadId) return;
      await this.#thumbs?.whenIdle();
      let text = '';
      try {
        text = await extractFrameText(doc, frame.pages);
      } catch {
        // A page without readable text stays searchable by its title.
      }
      if (id !== this.#loadId || !this.#index) return;
      this.#index.setFrameText(frame.index, text);
      const now = performance.now();
      const done = frame.index === model.frames.length - 1;
      if (done || now - this.#lastIndexUpdate > 400) {
        this.#lastIndexUpdate = now;
        this._indexProgress = this.#index.progress;
        if (this._query.trim() !== '') this.#runQuery();
        // Let the browser handle input between batches.
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
  }

  // ---------------------------------------------------------------- layout and scrolling

  #measure(): void {
    const scroller = this.#scroller;
    if (!scroller) return;
    const narrow = this.clientWidth < 640;
    if (narrow !== this._narrow) this._narrow = narrow;
    const padding = narrow ? 8 : 16;
    const rowWidth = Math.max(0, scroller.clientWidth - 2 * padding);
    if (Math.abs(rowWidth - this._rowWidth) >= 1) {
      if (!this.#pending) this.#pending = this.#anchorAt(0);
      this._rowWidth = rowWidth;
    }
    if (scroller.clientHeight !== this._viewHeight) this._viewHeight = scroller.clientHeight;
  }

  #relayout(): void {
    const model = this._model;
    if (!model || !this.#thumbs || this._rowWidth <= 0) {
      this.#layout = null;
      return;
    }
    this.#shown = visibleHeadings(model, this._matches);
    this.#layout = computeLayout({
      model,
      rowWidth: this._rowWidth,
      tileWidth: this._tileWidth,
      gap: this.#gap,
      aspect: this.#thumbs.aspect,
      captionHeight: CAPTION_HEIGHT,
      headingHeights: HEADING_HEIGHTS,
      breakHeight: BREAK_HEIGHT,
      collapsed: this._collapsed,
      unfolded: this._unfolded,
      expandAll: this.overlays === 'expand',
      matches: this._matches,
      shownHeadings: this.#shown,
    });
  }

  get #contentHeight(): number {
    return (this.#layout?.height ?? 0) + 2 * this.#padding;
  }

  /**
   * Takes over the scroll position of the grid. Scroll events arrive a frame late, so an
   * action right after a scroll (a key press after focus moved) must not use the old value.
   */
  #syncScroll(): void {
    const scroller = this.#scroller;
    if (scroller && Math.abs(scroller.scrollTop - this._scrollTop) > 0.5) this._scrollTop = scroller.scrollTop;
  }

  /** What is shown at this distance below the top of the grid, to keep it in place later. */
  #anchorAt(offset: number, clientX?: number): Pending | null {
    this.#syncScroll();
    const layout = this.#layout;
    if (!layout || layout.rows.length === 0) return null;
    const y = this._scrollTop + offset - this.#padding;
    const row = contentRow(layout.rows, rowAt(layout.rows, y));
    if (!row) return null;
    const fraction = Math.min(1, Math.max(0, (y - row.top) / Math.max(1, row.height)));
    if (row.kind === 'heading') return { kind: 'heading', id: row.heading.id, align: 'anchor', fraction, offset };
    let column = 0;
    if (clientX !== undefined) {
      const scroller = this.#scroller!;
      const x = clientX - scroller.getBoundingClientRect().left - this.#padding - this.#rowInset(layout);
      column = Math.floor(x / (this._tileWidth + this.#gap));
    }
    const tile = row.tiles[Math.min(row.tiles.length - 1, Math.max(0, column))];
    return { kind: 'frame', id: tile.frame.index, align: 'anchor', fraction, offset };
  }

  /** Turns a pending scroll target into a scroll position, now that the layout is known. */
  #applyPending(): void {
    const layout = this.#layout;
    if (!layout) return;
    const pending = this.#pending;
    const max = Math.max(0, this.#contentHeight - this._viewHeight);
    if (pending && this._viewHeight > 0) {
      const index = pending.kind === 'frame' ? layout.rowOfFrame[pending.id] : layout.rowOfHeading[pending.id];
      if (index >= 0) {
        const row = layout.rows[index];
        const top = row.top + this.#padding;
        if (pending.align === 'anchor') {
          this.#setScroll(top + (pending.fraction ?? 0) * row.height - (pending.offset ?? 0));
        } else if (pending.align === 'top') {
          this.#setScroll(top - 4);
        } else {
          const visible = top >= this._scrollTop && top + row.height <= this._scrollTop + this._viewHeight;
          if (!visible) this.#setScroll(top - Math.max(8, (this._viewHeight - row.height) * 0.3));
        }
        if (pending.kind === 'frame' && pending.focus) this.#focusFrame = pending.id;
      }
      this.#pending = null;
    }
    const clamped = Math.min(max, Math.max(0, this._scrollTop));
    if (clamped !== this._scrollTop) this.#setScroll(clamped);
  }

  /** Tiles start at the left edge, in line with the headings. */
  #rowInset(_layout: Layout): number {
    return 0;
  }

  #onScroll = (): void => {
    if (this.#scrollFrame) return;
    this.#scrollFrame = requestAnimationFrame(() => {
      this.#scrollFrame = 0;
      const scroller = this.#scroller;
      if (scroller && Math.abs(scroller.scrollTop - this._scrollTop) > 0.5) this._scrollTop = scroller.scrollTop;
    });
  };

  #visibleRows(): { rows: Row[]; first: number; last: number } {
    const layout = this.#layout;
    if (!layout || layout.rows.length === 0) return { rows: [], first: 0, last: -1 };
    const buffer = Math.max(200, this._viewHeight * 0.75);
    const top = this._scrollTop - this.#padding;
    const first = rowAt(layout.rows, top - buffer);
    const last = rowAt(layout.rows, top + this._viewHeight + buffer);
    return { rows: layout.rows.slice(first, last + 1), first, last };
  }

  // ---------------------------------------------------------------- previews

  #requestThumbnails(): void {
    const layout = this.#layout;
    const thumbs = this.#thumbs;
    if (!layout || !thumbs) return;
    const { rows } = this.#visibleRows();
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.round(this.#renderWidth * ratio);
    const top = this._scrollTop - this.#padding;
    const bottom = top + this._viewHeight;
    const inView: number[] = [];
    const nearby: number[] = [];
    for (const row of rows) {
      if (row.kind !== 'tiles') continue;
      const target = row.top + row.height > top && row.top < bottom ? inView : nearby;
      for (const tile of row.tiles) target.push(tile.frame.pages[tile.step]);
    }
    const wanted = new Map<number, number>();
    for (const page of inView) wanted.set(page, width);
    for (const page of nearby) if (!wanted.has(page)) wanted.set(page, width);
    thumbs.want(wanted);
  }

  #schedulePaint(): void {
    if (this.#paintFrame) return;
    this.#paintFrame = requestAnimationFrame(() => {
      this.#paintFrame = 0;
      this.#paint();
    });
  }

  /** Copies available previews onto the tiles' canvases. */
  #paint(): void {
    const thumbs = this.#thumbs;
    if (!thumbs) return;
    for (const canvas of this.renderRoot.querySelectorAll<HTMLCanvasElement>('canvas.preview')) {
      const page = Number(canvas.dataset.page);
      const thumbnail = thumbs.peek(page);
      const painted = this.#painted.get(canvas);
      if (!thumbnail || thumbnail.image.width === 0) continue;
      if (painted && painted.thumbnail === thumbnail && painted.page === page) continue;
      canvas.width = thumbnail.image.width;
      canvas.height = thumbnail.image.height;
      canvas.getContext('2d')?.drawImage(thumbnail.image, 0, 0);
      canvas.dataset.ready = 'true';
      this.#painted.set(canvas, { thumbnail, page });
    }
  }

  // ---------------------------------------------------------------- zoom

  #applyZoom(width: number, anchorOffset?: number, clientX?: number): void {
    if (!Number.isFinite(width) || width <= 0) return;
    if (this._rowWidth <= 0) {
      this.#zoomChosen = true;
      this.#wish = width;
      this._tileWidth = width;
      return;
    }
    this.#zoomChosen = true;
    const next = clampZoom(width, this._rowWidth, this.#gap);
    this.#wish = next;
    if (Math.abs(next - this._tileWidth) < 0.01) return;
    this.#pending = this.#anchorAt(anchorOffset ?? this._viewHeight / 2, clientX);
    this._tileWidth = next;
    storeZoom(next);
    // Render sharp previews once zooming has settled.
    this.#zooming = true;
    clearTimeout(this.#renderTimer);
    this.#renderTimer = window.setTimeout(() => {
      this.#zooming = false;
      this.#renderWidth = this._tileWidth;
      this.#requestThumbnails();
    }, 180);
  }

  #snap(direction: 'in' | 'out'): void {
    this.#applyZoom(snapZoom(this._tileWidth, this._rowWidth, this.#gap, direction));
  }

  #offsetOf(clientY: number): number {
    return clientY - this.#scroller!.getBoundingClientRect().top;
  }

  #onWheel = (event: WheelEvent): void => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
    this.#applyZoom(this._tileWidth * Math.exp(-delta * 0.004), this.#offsetOf(event.clientY), event.clientX);
  };

  #onTouchStart = (event: TouchEvent): void => {
    if (event.touches.length === 2) {
      this.#pinch = { distance: touchDistance(event.touches), width: this._tileWidth };
    }
  };

  #onTouchMove = (event: TouchEvent): void => {
    if (!this.#pinch || event.touches.length !== 2) return;
    event.preventDefault();
    const [a, b] = [event.touches[0], event.touches[1]];
    const scale = touchDistance(event.touches) / Math.max(1, this.#pinch.distance);
    this.#applyZoom(this.#pinch.width * scale, this.#offsetOf((a.clientY + b.clientY) / 2), (a.clientX + b.clientX) / 2);
  };

  #onTouchEnd = (event: TouchEvent): void => {
    if (event.touches.length < 2) this.#pinch = null;
  };

  #onGestureStart = (event: Event): void => {
    event.preventDefault();
    this.#gestureWidth = this._tileWidth;
  };

  #onGestureChange = (event: Event & { scale?: number; clientX?: number; clientY?: number }): void => {
    event.preventDefault();
    if (this.#pinch) return;
    const offset = event.clientY !== undefined ? this.#offsetOf(event.clientY) : undefined;
    this.#applyZoom(this.#gestureWidth * (event.scale ?? 1), offset, event.clientX);
  };

  #onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.composedPath()[0];
    const typing = target instanceof HTMLInputElement && target.type !== 'range';
    if (typing) {
      if (event.key === 'Escape' && this._query !== '') {
        this._query = '';
        this.#runQuery();
        event.preventDefault();
      }
      return;
    }
    if (this._lightbox) return;
    if (event.key === '+' || event.key === '=') this.#applyZoom(this._tileWidth * 1.2);
    else if (event.key === '-' || event.key === '_') this.#applyZoom(this._tileWidth / 1.2);
    else if (event.key === '/') this.renderRoot.querySelector<HTMLInputElement>('input[type="search"]')?.focus();
    else if (event.key === 'Escape' && this._tocOpen) this.#toggleToc();
    else return;
    event.preventDefault();
  }

  // ---------------------------------------------------------------- sections

  /** Opens or closes the table of contents; on opening, focus moves to the current entry. */
  #toggleToc(): void {
    this.#pending = this.#anchorAt(0);
    this._tocOpen = !this._tocOpen;
    const open = this._tocOpen;
    void this.updateComplete.then(() => {
      const target = open
        ? this.renderRoot.querySelector<HTMLElement>('.toc-entry[aria-current]')
          ?? this.renderRoot.querySelector<HTMLElement>('.toc-entry')
        : this.renderRoot.querySelector<HTMLElement>('[data-testid="toc-toggle"]');
      target?.focus({ preventScroll: !open });
    });
  }

  #toggleHeading(heading: Heading): void {
    this.#syncScroll();
    const next = new Set(this._collapsed);
    if (next.has(heading.id)) next.delete(heading.id);
    else next.add(heading.id);
    const layout = this.#layout;
    const row = layout && layout.rowOfHeading[heading.id] >= 0 ? layout.rows[layout.rowOfHeading[heading.id]] : null;
    if (row) {
      // Keep the heading where it is while its content appears or disappears.
      this.#pending = {
        kind: 'heading', id: heading.id, align: 'anchor', fraction: 0,
        offset: Math.max(0, row.top + this.#padding - this._scrollTop),
      };
    }
    this._collapsed = next;
  }

  #collapseAll(): void {
    if (!this._model) return;
    this._collapsed = new Set(this._model.headings.map((heading) => heading.id));
    this.#setScroll(0);
  }

  #expandAll(): void {
    this.#pending = this.#anchorAt(0);
    this._collapsed = new Set();
  }

  #toggleUnfold(frame: Frame): void {
    const next = new Set(this._unfolded);
    if (next.has(frame.index)) next.delete(frame.index);
    else next.add(frame.index);
    this._unfolded = next;
  }

  #scrollToHeading(heading: Heading): void {
    const next = new Set(this._collapsed);
    for (let h = heading.parent; h; h = h.parent) next.delete(h.id);
    if (next.size !== this._collapsed.size) this._collapsed = next;
    if (this.#shown && !this.#shown.has(heading.id)) {
      this._query = '';
      this.#runQuery();
    }
    this.#pending = { kind: 'heading', id: heading.id, align: 'top' };
    if (this._narrow) this._tocOpen = false;
    this.requestUpdate();
  }

  /** Makes a frame visible: opens collapsed sections, drops a filter that hides it, scrolls. */
  #reveal(frameIndex: number, options: { mark?: boolean; focus?: boolean } = {}): void {
    const model = this._model;
    if (!model) return;
    this.#syncScroll();
    const frame = model.frames[frameIndex];
    const next = new Set(this._collapsed);
    for (let h = frame.heading; h; h = h.parent) next.delete(h.id);
    if (next.size !== this._collapsed.size) this._collapsed = next;
    if (this._matches && !this._matches.has(frameIndex)) {
      this._query = '';
      this.#runQuery();
    }
    if (options.mark) this._marked = frameIndex;
    this.#pending = { kind: 'frame', id: frameIndex, align: 'reveal', focus: options.focus };
    this.requestUpdate();
  }

  // ---------------------------------------------------------------- search

  #onSearchInput(event: Event): void {
    this._query = (event.target as HTMLInputElement).value;
    clearTimeout(this.#queryTimer);
    this.#queryTimer = window.setTimeout(() => this.#runQuery(), 120);
  }

  #runQuery(): void {
    clearTimeout(this.#queryTimer);
    const index = this.#index;
    const model = this._model;
    if (!index || !model) return;
    const matches = index.query(this._query);
    const same = matches === null
      ? this._matches === null
      : this._matches !== null && matches.size === this._matches.size && [...matches].every((i) => this._matches!.has(i));
    const typed = this._query.trim() !== this.#lastQuery;
    this.#lastQuery = this._query.trim();
    if (same) return;
    if (typed) {
      // A new query starts at the top with every section open: a folded section must not
      // hide a match. Results that only grow as slide text arrives keep the reader's place.
      if (matches !== null && this._collapsed.size > 0) this._collapsed = new Set();
      this.#pending = null;
      this.#setScroll(0);
    } else {
      this.#pending = this.#anchorAt(0);
    }
    this._matches = matches;
    const count = matches ? matches.size : model.frames.length;
    this.dispatchEvent(new CustomEvent<FilterDetail>('filter', {
      detail: { query: this._query.trim(), count, total: model.frames.length },
      bubbles: true, composed: true,
    }));
  }

  // ---------------------------------------------------------------- selecting and lightbox

  #select(tile: TileSpec): void {
    const { frame, step } = tile;
    const event = new CustomEvent<SelectDetail>('select', {
      detail: { frameIndex: frame.index, step, pageIndex: frame.pages[step], pageLabel: frame.label, title: frame.title },
      bubbles: true, composed: true, cancelable: true,
    });
    if (!this.dispatchEvent(event)) return;
    this._lightbox = { frame: frame.index, step };
    if (this.deepLinks) this.#writeHash(frame.label);
  }

  #onNavigate(event: CustomEvent<LightboxPosition>): void {
    this._lightbox = event.detail;
    if (this.deepLinks && this._model) this.#writeHash(this._model.frames[event.detail.frame].label);
  }

  #closeLightbox(): void {
    const position = this._lightbox;
    if (!position) return;
    this._lightbox = null;
    this.#reveal(position.frame, { focus: true });
  }

  /** Frames that stepping in the lightbox moves through: those shown in the grid. */
  #stepOrder(): number[] {
    const model = this._model;
    if (!model) return [];
    const order: number[] = [];
    for (const frame of model.frames) if (!this._matches || this._matches.has(frame.index)) order.push(frame.index);
    return order;
  }

  // ---------------------------------------------------------------- deep links

  #onHashChange = (): void => {
    if (this.deepLinks && this._status === 'ready') this.#applyHash();
  };

  #applyHash(): void {
    const label = hashToLabel(window.location.hash);
    if (label !== null && !this.goTo(label)) this.#say(`Slide ${label} was not found.`);
  }

  #linkTo(label: string): string {
    const url = new URL(window.location.href);
    url.hash = labelToHash(label);
    return url.href;
  }

  #writeHash(label: string): void {
    try {
      history.replaceState(history.state, '', this.#linkTo(label));
    } catch {
      // Some embedding contexts forbid changing the address; the link button still works.
    }
  }

  async #copyLink(frameIndex: number): Promise<void> {
    const frame = this._model?.frames[frameIndex];
    if (!frame) return;
    const link = this.#linkTo(frame.label);
    let copied = false;
    try {
      await navigator.clipboard.writeText(link);
      copied = true;
    } catch {
      // While the lightbox is open the rest of the page is inert: work inside the dialog.
      const dialog = this._lightbox
        ? this.renderRoot.querySelector('sectile-lightbox')?.renderRoot.querySelector('dialog')
        : null;
      copied = legacyCopy(link, dialog ?? document.body);
    }
    this.#say(copied ? `Link to slide ${frame.label} copied.` : link);
  }

  #say(note: string): void {
    this._note = note;
    clearTimeout(this.#noteTimer);
    this.#noteTimer = window.setTimeout(() => { this._note = ''; }, 5000);
  }

  // ---------------------------------------------------------------- rendering

  protected render() {
    const model = this._model;
    const layout = this.#layout;
    const { rows } = this.#visibleRows();
    const crumbs = this.#crumbs();
    const current = crumbs[crumbs.length - 1] ?? null;
    const hasOverlays = model?.frames.some((frame) => frame.pages.length > 1) ?? false;
    const hasHeadings = (model?.headings.length ?? 0) > 0;
    const range = zoomRange(Math.max(1, this._rowWidth), this.#gap);
    const inset = layout ? this.#rowInset(layout) : 0;
    const allCollapsed = hasHeadings && model!.roots.every((heading) => this._collapsed.has(heading.id));

    return html`
      <div class="root ${this._narrow ? 'narrow' : ''}" @keydown=${this.#onKeyDown}>
        <div class="bar" role="group" aria-label="Viewer controls">
          ${hasHeadings ? html`
            <button class="tool" aria-label="Table of contents" title="Table of contents"
              aria-expanded=${this._tocOpen ? 'true' : 'false'} data-testid="toc-toggle"
              @click=${() => this.#toggleToc()}>
              ${icons.toc}
            </button>` : nothing}
          <nav class="crumbs" data-testid="crumbs" aria-label="Current section">
            ${crumbs.length === 0
              ? html`<span class="doc-title">${model?.title ?? ''}</span>`
              : crumbs.map((heading, i) => html`
                  ${i > 0 ? html`<span class="sep" aria-hidden="true">›</span>` : nothing}
                  <button class="crumb" @click=${() => this.#scrollToHeading(heading)}>${heading.title}</button>`)}
            ${model && this._structure < 1 ? html`
              <span class="pending" data-testid="structure-pending">reading sections
                ${Math.round(this._structure * 100)}\u00a0%</span>` : nothing}
          </nav>
          <div class="search">
            <input type="search" placeholder="Search slides" aria-label="Search slides" data-testid="search"
              .value=${this._query} @input=${this.#onSearchInput} ?disabled=${!model} />
            <span class="search-status" data-testid="search-status">${this.#searchStatus()}</span>
          </div>
          <div class="zoom">
            <button class="tool" aria-label="Zoom out" title="Zoom out to the next full row" data-testid="zoom-out"
              ?disabled=${!layout || this._tileWidth <= range.min + 0.5} @click=${() => this.#snap('out')}>
              ${icons.minus}
            </button>
            <input type="range" min="0" max="1" step="0.001" aria-label="Zoom" data-testid="zoom-slider"
              .value=${String(zoomToSlider(Math.max(range.min, this._tileWidth), range))} ?disabled=${!layout}
              @input=${(event: Event) =>
                this.#applyZoom(sliderToZoom(Number((event.target as HTMLInputElement).value), range))} />
            <button class="tool" aria-label="Zoom in" title="Zoom in to the next full row" data-testid="zoom-in"
              ?disabled=${!layout || this._tileWidth >= range.max - 0.5} @click=${() => this.#snap('in')}>
              ${icons.plus}
            </button>
          </div>
          ${hasHeadings ? html`
            <button class="tool" data-testid="collapse-all"
              aria-label=${allCollapsed ? 'Expand all sections' : 'Collapse all sections'}
              title=${allCollapsed ? 'Expand all sections' : 'Collapse all sections'}
              @click=${() => (allCollapsed ? this.#expandAll() : this.#collapseAll())}>
              ${allCollapsed ? icons.expand : icons.collapse}
            </button>` : nothing}
          ${hasOverlays ? html`
            <button class="tool" data-testid="overlays-toggle" aria-pressed=${this.overlays === 'expand' ? 'true' : 'false'}
              aria-label="Show every overlay step" title="Show every overlay step"
              @click=${() => { this.#pending = this.#anchorAt(0); this.overlays = this.overlays === 'expand' ? 'collapse' : 'expand'; }}>
              ${icons.layers}
            </button>` : nothing}
          ${this.src && !this.noDownload ? html`
            <a class="tool" href=${this.src} download aria-label="Download PDF" title="Download PDF"
              data-testid="download">${icons.download}</a>` : nothing}
        </div>

        <div class="body">
          ${this._tocOpen && model
            ? guard([model, current, this.#shown], () => this.#renderToc(model, current))
            : nothing}
          <div class="scroller" tabindex="-1" @scroll=${this.#onScroll}
            @pointerdown=${() => { if (this._narrow && this._tocOpen) this._tocOpen = false; }}>
            ${this._status === 'loading' ? html`
              <div class="message" role="status">Loading${this._loadProgress !== null
                ? html` ${Math.round(this._loadProgress * 100)} %` : '…'}</div>` : nothing}
            ${this._status === 'error' ? html`
              <div class="message error" role="alert">This PDF could not be shown. ${this._error}</div>` : nothing}
            ${layout && this._matches && this._matches.size === 0 ? html`
              <div class="message" role="status" data-testid="empty">
                No slide matches “${this._query.trim()}”.
                ${this._indexProgress < 1 ? ' Slide text is still being read.' : ''}
              </div>` : nothing}
            <div class="sheet" style="height:${this.#contentHeight}px">
              ${repeat(rows, (row) => rowKey(row), (row) => this.#renderRow(row, inset))}
            </div>
          </div>
        </div>

        <div class="note" role="status" data-testid="note" ?hidden=${this._note === ''}>${this._note}</div>

        <sectile-lightbox
          .model=${model}
          .doc=${this.#doc}
          .thumbs=${this.#thumbs}
          .order=${this._lightbox ? this.#stepOrder() : []}
          .position=${this._lightbox}
          .copyLinks=${this.deepLinks}
          .note=${this._note}
          @navigate=${this.#onNavigate}
          @close=${this.#closeLightbox}
          @copy-link=${(event: CustomEvent<number>) => this.#copyLink(event.detail)}
        ></sectile-lightbox>
      </div>
    `;
  }

  #searchStatus(): string {
    if (!this._model) return '';
    // Little room beside the typed words on a phone: the count only.
    if (this._narrow) return this._matches ? `${this._matches.size}/${this._model.frames.length}` : '';
    if (this._matches) {
      const reading = this._indexProgress < 1 ? ` · reading ${Math.round(this._indexProgress * 100)} %` : '';
      return `${this._matches.size} of ${this._model.frames.length}${reading}`;
    }
    return this._indexProgress < 1 ? `reading ${Math.round(this._indexProgress * 100)} %` : '';
  }

  /** Heading path of the first thing visible in the grid. */
  #crumbs(): Heading[] {
    const layout = this.#layout;
    if (!layout || layout.rows.length === 0) return [];
    const row = contentRow(layout.rows, rowAt(layout.rows, this._scrollTop - this.#padding + 12));
    if (!row) return [];
    return headingPath(row.kind === 'heading' ? row.heading : row.tiles[0].frame.heading);
  }

  #renderToc(model: DocumentModel, current: Heading | null): TemplateResult {
    return html`
      <nav class="toc" aria-label="Table of contents" data-testid="toc">
        <ul>
          ${model.headings.map((heading) => html`
            <li>
              <button class="toc-entry ${this.#shown && !this.#shown.has(heading.id) ? 'dim' : ''}"
                style="padding-left:${8 + (heading.level - 1) * 14}px"
                aria-current=${heading === current ? 'location' : nothing}
                @click=${() => this.#scrollToHeading(heading)}>${heading.title}</button>
            </li>`)}
        </ul>
      </nav>`;
  }

  #renderRow(row: Row, inset: number): TemplateResult {
    const top = row.top + this.#padding;
    if (row.kind === 'heading') {
      const { heading } = row;
      const level = Math.min(6, heading.level);
      const button = html`
        <button class="heading-button" data-fk="h${heading.id}" aria-expanded=${row.collapsed ? 'false' : 'true'}
          @click=${() => this.#toggleHeading(heading)}>
          <span class="chevron ${row.collapsed ? '' : 'open'}">${icons.chevron}</span>
          <span class="heading-text">${heading.title}</span>
        </button>`;
      const style = `top:${top}px;height:${row.height}px;left:${this.#padding}px;right:${this.#padding}px`;
      const attrs = { cls: `row heading level-${level}`, style, id: heading.id };
      switch (level) {
        case 1: return html`<h1 class=${attrs.cls} style=${attrs.style} data-heading=${attrs.id}>${button}</h1>`;
        case 2: return html`<h2 class=${attrs.cls} style=${attrs.style} data-heading=${attrs.id}>${button}</h2>`;
        case 3: return html`<h3 class=${attrs.cls} style=${attrs.style} data-heading=${attrs.id}>${button}</h3>`;
        case 4: return html`<h4 class=${attrs.cls} style=${attrs.style} data-heading=${attrs.id}>${button}</h4>`;
        case 5: return html`<h5 class=${attrs.cls} style=${attrs.style} data-heading=${attrs.id}>${button}</h5>`;
        default: return html`<h6 class=${attrs.cls} style=${attrs.style} data-heading=${attrs.id}>${button}</h6>`;
      }
    }
    if (row.kind === 'break') {
      return html`<div class="row break" role="separator"
        style="top:${top}px;height:${row.height}px;left:${this.#padding}px;right:${this.#padding}px"></div>`;
    }
    return html`
      <div class="row tiles" style="top:${top}px;left:${this.#padding + inset}px;gap:${this.#gap}px">
        ${repeat(row.tiles, (tile) => tileKey(tile), (tile) => this.#renderTile(tile))}
      </div>`;
  }

  #renderTile(tile: TileSpec): TemplateResult {
    const { frame, step, whole } = tile;
    const steps = frame.pages.length;
    const page = frame.pages[step];
    const width = this._tileWidth;
    const imageHeight = Math.round(width * (this.#thumbs?.aspect ?? 0.5625));
    const name = `Slide ${frame.label}${frame.title ? `: ${frame.title}` : ''}${whole ? '' : `, step ${step + 1} of ${steps}`}`;
    const key = `${frame.index}-${step}`;
    return html`
      <div class="tile ${this._marked === frame.index ? 'marked' : ''}" style="width:${width}px"
        data-frame=${frame.index} data-label=${frame.label} data-step=${step}>
        <button class="thumb" data-fk="t${key}" style="height:${imageHeight}px" aria-label=${name} title=${frame.title ?? frame.label}
          @click=${() => this.#select(tile)}>
          <canvas class="preview" data-page=${page}></canvas>
        </button>
        <div class="caption" style="height:${CAPTION_HEIGHT}px">
          <span class="label">${frame.label}</span>
          <span class="title">${frame.title ?? ''}</span>
          ${steps > 1 ? html`
            <button class="badge" data-fk="b${key}" data-testid="steps-badge"
              aria-label=${whole ? `Show the ${steps} steps of slide ${frame.label}` : `Hide the steps of slide ${frame.label}`}
              title=${whole ? `${steps} steps: show them` : 'Hide the steps'}
              aria-expanded=${whole ? 'false' : 'true'}
              ?disabled=${this.overlays === 'expand'}
              @click=${() => this.#toggleUnfold(frame)}>
              ${whole ? steps : `${step + 1}/${steps}`}
            </button>` : nothing}
          ${this.deepLinks ? html`
            <button class="copy" data-fk="c${key}" aria-label="Copy link to slide ${frame.label}" title="Copy link to this slide"
              @click=${() => this.#copyLink(frame.index)}>${icons.link}</button>` : nothing}
        </div>
      </div>`;
  }

  static styles = [theme, viewerStyles];
}

const rowKey = (row: Row): string =>
  row.kind === 'heading' ? `h${row.heading.id}` : row.kind === 'break' ? `b${row.top}` : `t${tileKey(row.tiles[0])}`;

/** The row at this index, or the nearest one that holds a heading or tiles. */
function contentRow(rows: readonly Row[], index: number): Exclude<Row, { kind: 'break' }> | null {
  for (let i = index; i < rows.length; i++) {
    const row = rows[i];
    if (row.kind !== 'break') return row;
  }
  for (let i = Math.min(index, rows.length) - 1; i >= 0; i--) {
    const row = rows[i];
    if (row.kind !== 'break') return row;
  }
  return null;
}

const tileKey = (tile: TileSpec): string => `${tile.frame.index}:${tile.whole ? 'w' : tile.step}`;

function touchDistance(touches: TouchList): number {
  return Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
}

function readStoredZoom(): number | null {
  try {
    const value = Number(window.localStorage.getItem(ZOOM_STORAGE_KEY));
    return Number.isFinite(value) && value >= 40 ? value : null;
  } catch {
    return null;
  }
}

function storeZoom(width: number): void {
  try {
    window.localStorage.setItem(ZOOM_STORAGE_KEY, String(Math.round(width * 100) / 100));
  } catch {
    // Storage may be unavailable (private mode, sandboxed frame). Zoom then starts fresh.
  }
}

function legacyCopy(text: string, container: Element): boolean {
  const area = document.createElement('textarea');
  area.value = text;
  area.style.position = 'fixed';
  area.style.opacity = '0';
  container.append(area);
  area.select();
  let done = false;
  try {
    done = document.execCommand('copy');
  } catch {
    done = false;
  }
  area.remove();
  return done;
}

/** Folder of the running script; the worker and decoder files lie beside it. */
function scriptBase(): string {
  return import.meta.url;
}

function resolveAsset(base: string, name: string): string {
  return new URL(name, base).href;
}

customElements.define('sectile-viewer', SectileViewer);

declare global {
  interface HTMLElementTagNameMap {
    'sectile-viewer': SectileViewer;
  }
}
