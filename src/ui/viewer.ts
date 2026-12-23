import { LitElement, html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { guard } from 'lit/directives/guard.js';
import { repeat } from 'lit/directives/repeat.js';
import { GlobalWorkerOptions, getDocument, type PDFDocumentLoadingTask, type PDFDocumentProxy } from 'pdfjs-dist';
import {
  buildModel, chapterOf, findFrame, framesUnder, headingPath, outlinePrefix, resolveLeafMode,
  type DocumentModel, type Frame, type Heading, type LeafBookmarks, type ModelSettings,
} from '../core/model.js';
import {
  computeLayout, fitsFolder, hasOwnPile, isGroup, rowAt, rowOwner,
  type Cell, type Layout, type Row, type TilesRow, type TileSpec, type TrayPart,
} from '../core/layout.js';
import { trayOutline, type TrayRect } from '../core/tray.js';
import { coverOf, pictureShare } from '../core/cover.js';
import { SearchIndex, visibleHeadings } from '../core/search.js';
import type { Tag } from '../core/tags.js';
import { addTagTerm, removeTagTerms, tagState } from '../core/query.js';
import { legacyCopy } from './clipboard.js';
import { tagStyle } from './tagstyle.js';
import {
  clampZoom, fillNearest, fills, fitWidth, gapFor, sliderToZoom, snapZoom, zoomRange, zoomToSlider,
} from '../core/zoom.js';
import { readFragment, writeFragment, type LinkFragment } from '../core/fileparam.js';
import { clickSelection, formatRanges, moveTarget, parseRanges, type SelectionGround, type SelectionMove } from '../core/selection.js';
import { LinkGraph, NO_RELATIONS, type Relations } from '../core/links.js';
import { formatSize } from '../core/statistics.js';
import { carryOver } from '../core/carry.js';
import { renderPictureSignature } from '../pdf/picture.js';
import { readRawDocument, readSkeleton, resolveOutline, type PdfDocumentLike } from '../pdf/load.js';
import { PageFacts } from '../pdf/facts.js';
import { PdfThumbnailSource, type Thumbnail, type ThumbnailSource } from '../pdf/thumbs.js';
import { icons } from './icons.js';
import { theme } from './theme.js';
import { viewerStyles } from './viewer.styles.js';
import './lightbox.js';
import {
  CHAPTER_COLOURS, ZOOM_FILLS_STORAGE_KEY, cellKey, chapterIndex, contentRow, countFrames, coverStartOf, fileNameOf,
  headingElement, pixelRatio, readStoredFlag, readStoredZoom, resolveAsset, rowKey, selectionMoveOf, snapToPixels, storeFlag, storeZoom,
  touchDistance,
} from './util.js';
import type { Place, SelectDetail, ReadyDetail, SelectionDetail, BarToggleDetail, FilterDetail } from './details.js';
import { renderInfo, renderOptions, renderToc, searchStatus } from './panels.js';
import { iconMarkup } from './pieces.js';
import { createContext, type ViewerParts } from './context.js';
import { OtherDecks, Reading, deckOf, keptUnder, type OtherDeck } from './deck.js';
import type { Deck, Extension, OpenedDeck, Target } from './extension.js';
import { ExtensionHost, adoptSheets } from './host.js';
import { BREAK_HEIGHT, captionHeightFor, nameHeightFor, TRAY_RADIUS, NAME_COUNT_MIN_WIDTH, HEADING_HEIGHTS, DEFAULT_TILE_WIDTH, REFIT_SHRINK } from './measures.js';
import './minimap.js';
import { renderSelectionPanel } from './selectionpanel.js';
import { Surfaces, barName, renderBarButton } from './surfaces.js';
import { renderTagList, renderTagPanel, type TagList } from './tagpanel.js';
import { throughFilters } from './filters.js';
import { dataAttributes, decorated, type Decorated } from './pieces.js';
import { renderPile } from './pile.js';
import { HOLD_MS, pendingFor, type Pending } from './place.js';
import type { MinimapGeometry } from './minimap.js';
import type { LightboxPosition } from './lightbox.js';


const MAP_STORAGE_KEY = 'sectile.minimap';
const SELECTION_STORAGE_KEY = 'sectile.selection';
const CHANGES_STORAGE_KEY = 'sectile.changes';


/**
 * `<sectile-viewer src="deck.pdf">` shows a PDF as a zoomable grid of slide previews with
 * the PDF's sections as headings.
 *
 * @fires loaded - The slides are known and shown; headings may still follow. Detail: {@link ReadyDetail}.
 * @fires ready - The whole structure of the PDF is available. Detail: {@link ReadyDetail}.
 * @fires select - A slide was opened (double click, Enter); cancel it to keep the lightbox closed.
 *   Detail: {@link SelectDetail}.
 * @fires selectionchange - The set of selected slides changed. Detail: {@link SelectionDetail}.
 * @fires filter - The search result changed. Detail: {@link FilterDetail}.
 * @fires bartoggle - The reader opened or closed the bar under the toolbar with its button.
 *   Detail: {@link BarToggleDetail}.
 *
 * @slot toolbar-start - Controls of the host page at the start of the toolbar, such as a link
 *   back to a list; links and buttons there look like the toolbar's own tools.
 */
export class SectileViewer extends LitElement {
  static properties = {
    src: { type: String },
    leafBookmarks: { type: String, attribute: 'leaf-bookmarks' },
    structure: { type: String },
    overlays: { type: String },
    zoom: { type: Number },
    deepLinks: { type: Boolean, attribute: 'deep-links' },
    linkFragment: { type: String, attribute: 'link-fragment' },
    cacheKey: { attribute: 'cache-key' },
    fileName: { attribute: 'file-name' },
    workerSrc: { type: String, attribute: 'worker-src' },
    noDownload: { type: Boolean, attribute: 'no-download' },
    emptySections: { type: String, attribute: 'empty-sections' },
    tocNumbers: { type: String, attribute: 'toc-numbers' },
    plainPreviews: { type: Boolean, attribute: 'plain-previews' },
    relatedOnly: { type: Boolean, attribute: 'related-only' },
    minimap: { type: String },
    _map: { state: true },
    _options: { state: true },
    _infoOpen: { state: true },
    _selected: { state: true },
    _selectionOpen: { state: true },
    _changesOpen: { state: true },
    _linkCount: { state: true },
    _checking: { state: true },
    _status: { state: true },
    _error: { state: true },
    _loadProgress: { state: true },
    _bytes: { state: true },
    _model: { state: true },
    _tileWidth: { state: true },
    _rowWidth: { state: true },
    _viewHeight: { state: true },
    _scrollTop: { state: true },
    _collapsed: { state: true },
    _piled: { state: true },
    _unfolded: { state: true },
    _query: { state: true },
    _matches: { state: true },
    _indexProgress: { state: true },
    _structure: { state: true },
    _tocOpen: { state: true },
    _lightbox: { state: true },
    _marked: { state: true },
    _ringed: { state: true },
    _note: { state: true },
    _narrow: { state: true },
    _extRevision: { state: true },
    _tagsOpen: { state: true },
    _tagList: { state: true },
    _pins: { state: true },
  };

  /** URL of the PDF. */
  declare src: string | null;
  /** How bookmarks without children are shown: `auto`, `title` or `heading`. */
  declare leafBookmarks: LeafBookmarks;
  /** How pages and bookmarks are read: `auto`, `labels`, `pages`, or a reader of the host's. */
  declare structure: NonNullable<ModelSettings['structure']>;
  /** `collapse` shows one tile per frame, `expand` one tile per page. */
  declare overlays: 'collapse' | 'expand';
  /** Tile width in CSS pixels. Without it, the last zoom level of this browser is used. */
  declare zoom: number | null;
  /** Read the slide to show from the page address (`#p=<label>`) and offer to copy links. */
  declare deepLinks: boolean;
  /**
   * Whose the fragment of the address is, with deep links on. `own` (default): the viewer's,
   * `#p=…&sel=…`. `query`: a host page keeps its own place in the fragment and the viewer
   * reads and writes its part after a question mark, `#deck/handout.pdf?p=…&sel=…`.
   */
  declare linkFragment: LinkFragment;
  /**
   * Names the content of the PDF shown, such as a hash of its bytes. With a key, previews,
   * texts and links are kept in the browser and taken from there on a later visit with the
   * same key. Without one, nothing is kept beyond the page.
   */
  declare cacheKey: string | null;
  /**
   * The PDF's file name, for an address that has none, such as a `blob:` address. Names a PDF
   * without a title, and a download is saved under it. Without it the address is used.
   */
  declare fileName: string | null;
  /** URL of the PDF.js worker script. Defaults to `pdf.worker.js` beside the script. */
  declare workerSrc: string | null;
  /** Hide the download button. */
  declare noDownload: boolean;
  /**
   * What a search does with sections that hold no match: `hide` (default) removes them,
   * `keep` leaves their headings and puts a placeholder where their slides were.
   */
  declare emptySections: 'hide' | 'keep';
  /**
   * What the contents show beside a heading: `slides` (default), the number of its slides, for
   * work on a deck; `pages`, the label of the page it starts on, as PDF readers do, for readers.
   */
  declare tocNumbers: 'slides' | 'pages';
  /**
   * Show small previews as rendered, true to the colours of the PDF. By default they are
   * sharpened and darkened a little so that their text is easier to read.
   */
  declare plainPreviews: boolean;
  /**
   * While slides are selected, show only them and the slides related to them by links
   * (those they link to and those that link to them); everything else is hidden.
   */
  declare relatedOnly: boolean;
  /** `on` or `off` shows or hides the map at the right edge. Default: as last time, else on. */
  declare minimap: 'on' | 'off' | null;
  declare _map: boolean;
  declare _options: boolean;
  /** The popover "About this PDF" is open. */
  declare _infoOpen: boolean;
  /** Indices of the selected frames. */
  declare _selected: ReadonlySet<number>;
  /** Whether the panel with the selected range is shown; the toolbar button toggles it. */
  declare _selectionOpen: boolean;
  /** True while the changes bar is shown; the toolbar button hides it. */
  declare _changesOpen: boolean;
  /** Number of links between slides found so far; grows while the PDF is read. */
  declare _linkCount: number;
  /** Carried-over previews of slides in the grid that are not checked yet. */
  declare _checking: number;

  declare _status: 'idle' | 'loading' | 'ready' | 'error';
  declare _error: string;
  declare _loadProgress: number | null;
  /** Length of the PDF shown, in bytes, as the server reported it; null while unknown. */
  declare _bytes: number | null;
  declare _model: DocumentModel | null;
  declare _tileWidth: number;
  declare _rowWidth: number;
  declare _viewHeight: number;
  declare _scrollTop: number;
  declare _collapsed: ReadonlySet<number>;
  /** Headings whose own slides lie in one pile without a name. Apart from `_collapsed`: folding a heading hides its pile, opening it shows the pile again. */
  declare _piled: ReadonlySet<number>;
  declare _unfolded: ReadonlySet<number>;
  declare _query: string;
  /** The panel of tag chips is open. */
  declare _tagsOpen: boolean;
  /** The list of tags under the search box while a word that begins with # is typed. */
  declare _tagList: TagList | null;
  /** Pinned tags: their slides carry an edge in the tag's colour. For this deck and visit only. */
  declare _pins: ReadonlySet<string>;
  declare _matches: Set<number> | null;
  declare _indexProgress: number;
  /** Share of the outline whose targets are known, 0..1. Headings appear as it grows. */
  declare _structure: number;
  declare _tocOpen: boolean;
  declare _lightbox: LightboxPosition | null;
  declare _marked: number | null;
  /** Id of the group that was jumped to and is ringed for it, or null. */
  declare _ringed: number | null;
  declare _note: string;
  declare _narrow: boolean;
  /** Counts up when what the extensions contribute changed. */
  declare _extRevision: number;

  readonly #parts: ViewerParts = {
    element: this,
    deck: () => this.#deck,
    shown: () => this.#stepOrder(),
    selection: () => this._selected,
    top: () => this.#topFrame(),
    select: (frames) => this.#setSelection(frames, null),
    reveal: (frame, options) => this.#reveal(frame, options),
    open: (frame, step) => { this.#openFrame(frame, step); },
    lightbox: () => this._lightbox,
    refresh: (keepPlace, show) => this.#refresh(keepPlace, show),
    icon: iconMarkup,
    say: (note) => this.#say(note),
    panel: (extension, name) => this.#surfaces.panel(extension, name),
    openPanel: (extension) => this.#surfaces.openPanel(extension),
    openDeck: (url, cacheKey) => this.#openDeck(url, cacheKey),
  };
  readonly #extensions = new ExtensionHost((extension, kept) => createContext(this.#parts, extension, kept));
  readonly #surfaces = new Surfaces(this, this.#extensions);
  /** The PDF shown, as extensions see it, and its document. */
  #deck: Deck | null = null;
  #deckDoc: PDFDocumentProxy | null = null;
  #reading = new Reading();

  #loadId = 0;
  #task: PDFDocumentLoadingTask | null = null;
  #doc: PDFDocumentProxy | null = null;
  #thumbs: ThumbnailSource | null = null;
  #index: SearchIndex | null = null;
  #layout: Layout | null = null;
  #shown: Set<number> | null = null;
  #pending: Pending | null = null;
  #resize: ResizeObserver | null = null;
  /** Distance of the grid from the top of the element, as last measured. */
  #gridOffset: number | null = null;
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
    this.structure = 'auto';
    this.overlays = 'collapse';
    this.zoom = null;
    this.deepLinks = false;
    this.linkFragment = 'own';
    this.cacheKey = null;
    this.workerSrc = null;
    this.fileName = null;
    this.noDownload = false;
    this.emptySections = 'hide';
    this.tocNumbers = 'slides';
    this.plainPreviews = false;
    this.relatedOnly = false;
    this.minimap = null;
    const map = readStoredFlag(MAP_STORAGE_KEY);
    this.#mapChosen = map !== null;
    this._map = map ?? true;
    this._options = false;
    this._infoOpen = false;
    this._selected = new Set();
    // Closed until the reader opens it: a click on a slide brings up the toolbar button only.
    this._selectionOpen = readStoredFlag(SELECTION_STORAGE_KEY) ?? false;
    this._changesOpen = readStoredFlag(CHANGES_STORAGE_KEY) ?? true;
    this._tagsOpen = false;
    this._tagList = null;
    this._pins = new Set();
    this._linkCount = 0;
    this._checking = 0;
    this._status = 'idle';
    this._error = '';
    this._loadProgress = null;
    this._bytes = null;
    this._model = null;
    const stored = readStoredZoom();
    this.#zoomChosen = stored !== null;
    this.#wish = stored ?? DEFAULT_TILE_WIDTH;
    this.#fills = stored === null ? null : readStoredFlag(ZOOM_FILLS_STORAGE_KEY);
    this._tileWidth = this.#wish;
    this.#renderWidth = this._tileWidth;
    this._rowWidth = 0;
    this._viewHeight = 0;
    this._scrollTop = 0;
    this._collapsed = new Set();
    this._piled = new Set();
    this._unfolded = new Set();
    this._query = '';
    this._matches = null;
    this._indexProgress = 0;
    this._structure = 1;
    this._tocOpen = false;
    this._lightbox = null;
    this._marked = null;
    this._ringed = null;
    this._note = '';
    this._narrow = false;
    this._extRevision = 0;
  }

  // ---------------------------------------------------------------- public API
  /** The document model, once `ready` has fired. */
  get model(): DocumentModel | null {
    return this._model;
  }

  /**
   * The place in the grid: the slide at the top (by page label), how far it is scrolled past
   * (`fraction` of its row) and how far below the top its row begins otherwise (`offset`, in
   * pixels). Null before the grid is laid out. Setting it scrolls there; before the PDF is
   * read, as soon as its slides are known.
   */
  get place(): Place | null {
    const model = this._model;
    const layout = this.#layout;
    const anchor = this.#anchorAt(0);
    if (!model || !layout || !anchor) return null;
    if (anchor.kind === 'frame') return { slide: model.frames[anchor.id].name, fraction: anchor.fraction ?? 0, offset: anchor.offset ?? 0 };
    // A heading at the top: the first slide below it, where it stands now.
    for (let i = Math.max(0, rowAt(layout.rows, this._scrollTop - this.#padding)); i < layout.rows.length; i++) {
      const row = layout.rows[i];
      if (row.kind === 'tiles' && row.tiles.length > 0) {
        return { slide: row.tiles[0].frame.name, fraction: 0, offset: row.top + this.#padding - this._scrollTop };
      }
    }
    return null;
  }

  set place(value: Place | null) {
    if (!value || typeof value.slide !== 'string') return;
    if (!this._model) {
      this.#wishPlace = value;
      return;
    }
    const pending = pendingFor(this._model, value);
    if (!pending) return;
    this.#hold = { place: value, until: performance.now() + HOLD_MS };
    this.#pending = pending;
    this.requestUpdate();
  }

  /** Where the held place is in this model, or null when nothing holds (any more). */
  #held(model: DocumentModel | null = this._model): Pending | null {
    if (!this.#hold || !model || performance.now() > this.#hold.until) {
      this.#hold = null;
      return null;
    }
    return pendingFor(model, this.#hold.place);
  }

  /** What to keep in view through a change of the layout: a held place, else what is at the top. */
  #keepAnchor(): Pending | null {
    return this.#held() ?? this.#anchorAt(0);
  }

  /** Scrolls to the slide with this page label and marks it. Returns false when there is none. */
  goTo(pageLabel: string): boolean {
    const frame = this._model ? findFrame(this._model, pageLabel) : null;
    if (!frame) return false;
    this.#reveal(frame.index, { mark: true });
    return true;
  }

  /**
   * How many pages had their text read from the PDF and how many took it from the store, and
   * how many small pictures for the comparison were rendered and taken from the store; the
   * PDF shown and the one compared with together. For diagnostics and tests.
   */
  get readings(): { read: number; kept: number; pictures: number; keptPictures: number } {
    const all = [this.#facts, ...this.#others.facts()].filter((facts): facts is PageFacts => !!facts);
    const sum = (pick: (facts: PageFacts) => number) => all.reduce((total, facts) => total + pick(facts), 0);
    return { read: sum((f) => f.read), kept: sum((f) => f.kept), pictures: sum((f) => f.rendered), keptPictures: sum((f) => f.keptPictures) };
  }

  /**
   * How many previews are held ready and how many pixels they take, how many were rendered
   * and how many taken from the store; for diagnostics and tests.
   */
  get previews(): {
    held: number; pixels: number; rendered: number; kept: number;
    carried: number; confirmed: number; replaced: number; waiting: number;
  } {
    const thumbs = this.#thumbs as (ThumbnailSource & Partial<Pick<PdfThumbnailSource,
      'cachedCount' | 'cachedPixels' | 'renderedCount' | 'keptCount' | 'carriedCount' | 'confirmedCount' | 'replacedCount' | 'provisionalPages'>>) | null;
    return {
      held: thumbs?.cachedCount ?? 0, pixels: thumbs?.cachedPixels ?? 0,
      rendered: thumbs?.renderedCount ?? 0, kept: thumbs?.keptCount ?? 0,
      carried: thumbs?.carriedCount ?? 0, confirmed: thumbs?.confirmedCount ?? 0,
      replaced: thumbs?.replacedCount ?? 0, waiting: thumbs?.provisionalPages?.size ?? 0,
    };
  }

  /** Sets the zoom: a tile width in CSS pixels, or a number of columns that fill the row. */
  setZoom(zoom: number | { columns: number }): void {
    if (typeof zoom === 'number') {
      if (Number.isFinite(zoom) && zoom > 0) this.#applyZoom(zoom);
      return;
    }
    const columns = Math.round(zoom.columns);
    if (!Number.isFinite(columns) || columns < 1) return;
    if (this._rowWidth > 0) this.#applyZoom(fitWidth(columns, this._rowWidth, this.#gapRule));
    else this.#wishColumns = columns; // applied once the width of the row is known
  }

  /** Moves keyboard focus into the grid, so that the zoom and search keys work. */
  focus(options?: FocusOptions): void {
    const scroller = this.#scroller;
    if (scroller) scroller.focus(options);
    else super.focus(options);
  }

  /** The selected slides as text with ranges of page labels, e.g. `0:02-0:05, 1:03`. */
  get selection(): string {
    return this._model ? formatRanges(this._model.frames.map((frame) => frame.name), this._selected) : '';
  }

  /** Selects the slides named by a range text; an empty text clears the selection. */
  set selection(text: string) {
    if (!this._model) return;
    this.#setSelection(parseRanges(text, this._model.frames.map((frame) => frame.name)), null);
  }

  /**
   * The slides a slide links to and the slides that link to it, as page labels. Complete
   * once the PDF has been read through (when the search stops showing "reading").
   */
  linksOf(pageLabel: string): { to: string[]; from: string[] } {
    const model = this._model;
    const frame = model ? findFrame(model, pageLabel) : null;
    if (!model || !frame) return { to: [], from: [] };
    const label = (index: number) => model.frames[index].name;
    return { to: this.#graph.targets(frame.index).map(label), from: this.#graph.sources(frame.index).map(label) };
  }

  /** Opens the lightbox on a slide, without firing `select`. */
  open(pageLabel: string, step?: number): boolean {
    const frame = this._model ? findFrame(this._model, pageLabel) : null;
    return frame ? this.#openFrame(frame.index, step) : false;
  }

  #openFrame(index: number, step?: number): boolean {
    const frame = this._model?.frames[index];
    if (!frame) return false;
    const last = frame.pages.length - 1;
    this._lightbox = { frame: index, step: Math.min(last, Math.max(0, step ?? last)) };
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

  /**
   * Loads the PDF again and swaps the new version in, keeping zoom, place, selection,
   * search and folded sections. The grid stays as it is until the new version is ready.
   * `url` names where to load from, for a host whose server would answer the same address
   * from a cache; `src` stays what it is. Resolves to false when the new version could not
   * be read; the old one then stays.
   */
  async reload(url?: string): Promise<boolean> {
    if (url !== undefined) this.#url = url;
    if (!this.#url || !this.isConnected) return false;
    if (!this._model || !this.#doc || this._status !== 'ready' || this._structure < 1) {
      // Nothing complete to keep: load as on the first time.
      await this.#load();
      return this._status === 'ready';
    }
    return this.#swap();
  }


  /**
   * Whether the bar under the toolbar (changes, and the sections of extensions) is open. It is drawn when it is open
   * and has something to hold. Writing it opens or closes the bar as its toolbar button does,
   * but is not kept as the reader's choice; it can be written before the PDF is read.
   */
  get barOpen(): boolean {
    return this._changesOpen;
  }

  set barOpen(open: boolean) {
    const value = Boolean(open);
    if (value === this._changesOpen) return;
    // The bar takes height from the grid: keep what is in view where it is.
    if (this._model) this.#pending ??= this.#anchorAt(0);
    this._changesOpen = value;
    if (!value) this.#surfaces.closeBarPanel();
  }

  /** Shows a short note at the bottom of the viewer for a few seconds. */
  notify(note: string): void {
    this.#say(note);
  }

  // ---------------------------------------------------------------- lifecycle

  /** Installs an extension (see `Extension`), before or after the PDF is read; returns it. */
  use<E extends Extension>(extension: E): E {
    this.#extensions.use(extension);
    this._extRevision++;
    return extension;
  }

  /** Takes an extension off again; what its `setup` returned is called. */
  unuse(extension: Extension): void {
    this.#surfaces.forget(extension);
    this.#extensions.remove(extension);
    this._extRevision++;
  }

  connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('hashchange', this.#onHashChange);
    window.addEventListener('resize', this.#onWindowResize);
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
    window.removeEventListener('resize', this.#onWindowResize);
    this.#resize?.disconnect();
    this.#resize = null;
    cancelAnimationFrame(this.#scrollFrame);
    cancelAnimationFrame(this.#paintFrame);
    clearTimeout(this.#renderTimer);
    // A width still settling is the width to render at when the element comes back.
    this.#zooming = false;
    this.#renderWidth = this._tileWidth;
    clearTimeout(this.#queryTimer);
    clearTimeout(this.#noteTimer);
    this.#scrollFrame = 0;
    this.#paintFrame = 0;
    this._lightbox = null;
    this.#unload();
    this.#swapId++;
    this.#others.drop();
  }

  /**
   * The window may have moved to a screen with another pixel density (or the browser zoom
   * changed): sizes snapped to device pixels and the previews then need doing again.
   */
  #onWindowResize = (): void => {
    const ratio = pixelRatio();
    if (ratio === this.#ratio) return;
    this.#ratio = ratio;
    if (this._rowWidth <= 0) return;
    this.#pending ??= this.#keepAnchor();
    this._tileWidth = this.#shownWidth();
    this.#layout = null;
    this.requestUpdate();
  };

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
    if (changed.has('src')) this.#url = this.src;
        if (changed.has('src') || changed.has('workerSrc') || (changed.has('plainPreviews') && this.#doc)) void this.#load();
    if ((['leafBookmarks', 'structure'] as const).some((name) => changed.has(name)) && this.#doc && !changed.has('src')) void this.#load();
    // A scroll the reader made since the last scroll event must not be undone below.
    if (!this.#scrollOwned && !this.#pending) this.#syncScroll();

    if (changed.has('minimap') && (this.minimap === 'on' || this.minimap === 'off')) {
      this.#mapChosen = true;
      this._map = this.minimap === 'on';
    }
    if (changed.has('zoom') && this.zoom !== null && Number.isFinite(this.zoom) && this.zoom > 0) {
      this.#zoomChosen = true;
      this.#wish = this.zoom;
      this.#fills = this._rowWidth > 0 ? this.#fillsRow(this.zoom) : null;
      if (this._rowWidth > 0) this._tileWidth = this.#shownWidth();
    }
    if (changed.has('_rowWidth') && this._rowWidth > 0) {
      if (this.#wishColumns !== null) {
        this.#zoomChosen = true;
        this.#wish = fitWidth(this.#wishColumns, this._rowWidth, this.#gapRule);
        this.#fills = true;
        this.#wishColumns = null;
      } else if (!this.#zoomChosen) {
        // No zoom level from the host or an earlier visit: whole columns fill the row, as
        // many as come closest to the default width. The tiles the reader then sees are the
        // size later rows come closest to.
        this.#zoomChosen = true;
        this.#wish = fillNearest(DEFAULT_TILE_WIDTH, this._rowWidth, this.#gapRule);
        this.#fills = true;
      }
      // A zoom level set before the row was known fills it or not by this first row.
      this.#fills ??= this.#fillsRow(this.#wish);
      // The wish survives a narrow window or an open panel: the old row brings the tiles back.
      const before = this._tileWidth;
      this._tileWidth = this.#shownWidth();
      // A refit, not the first row: sharp previews once the width has settled, as after a zoom.
      const previous = changed.get('_rowWidth') as number | undefined;
      if (previous !== undefined && previous > 0 && Math.abs(this._tileWidth - before) >= 0.01) this.#settle();
    }
    // Outside a zoom gesture the previews are rendered at the size they are shown.
    if (!this.#zooming) this.#renderWidth = this._tileWidth;

    // Re-rendering rows can move the focused control in the DOM, which makes it lose focus.
    const active = (this.renderRoot as ShadowRoot).activeElement;
    this.#focusKey = active?.getAttribute('data-fk') ?? null;

    const layoutKeys = [
      '_model', '_tileWidth', '_rowWidth', '_collapsed', '_piled', '_unfolded', '_matches', 'overlays', 'emptySections',
    ];
    // Relations first: with "related only" they decide which slides the layout holds.
    let refiltered = false;
    if (changed.has('_selected') || changed.has('_linkCount') || changed.has('_model') || changed.has('relatedOnly')) {
      this.#relations = this._selected.size > 0 ? this.#graph.related(this._selected) : NO_RELATIONS;
      this.#relationCursor = { to: -1, from: -1 };
      refiltered = this.#applyFilter();
    }
    if (['_extRevision', '_model'].some((key) => changed.has(key))) refiltered = this.#applyFilter() || refiltered;
    const relaid = !this.#layout || refiltered || layoutKeys.some((key) => changed.has(key));
    if (relaid) this.#relayout();
    this.#updateMap(changed, relaid);
    this.#applyPending();
  }

  /** What the map draws, anew when something it shows changed. */
  #updateMap(changed: PropertyValues, relaid: boolean): void {
    const drawn = ['_marked', '_map', '_selected', '_linkCount', '_extRevision'];
    if (relaid || drawn.some((key) => changed.has(key))) {
      // Under a search the map keeps the whole deck and shades what does not match, so the
      // reader sees where in the lecture the matches lie.
      this.#mapLayout = this.#layout && this._matches && this._map ? this.#computeLayout(null) : this.#layout;
      this.#mapGeometry = this.#mapLayout ? {
        layout: this.#mapLayout, rowWidth: this._rowWidth, tileWidth: this._tileWidth, gap: this.#gap,
        padding: this.#padding, captionHeight: this.#captionHeight, marked: this._marked, matches: this._matches,
        selected: this._selected, relations: this.#relations,
        ...this.#extensions.mapColouring(this._model!),
      } : null;
    }
  }

  protected updated(): void {
    adoptSheets(this.renderRoot as ShadowRoot, this.#extensions.styleSheets());
    this.#surfaces.draw();
    this.#checkBarWrap();
    const scroller = this.#scroller;
    if (scroller && this.#scrollOwned) {
      this.#scrollOwned = false;
      if (Math.abs(scroller.scrollTop - this._scrollTop) > 0.5) scroller.scrollTop = this._scrollTop;
    }
    this.#requestThumbnails();
    this.#wantCovers();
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
  #mapGeometry: MinimapGeometry | null = null;
  /** The layout the map shows: the grid's own, or the whole deck while a search filters the grid. */
  #mapLayout: Layout | null = null;
  #mapChosen = false;
  /** What the search alone lets through; `_matches` is that, narrowed by "related only". */
  #searchMatches: Set<number> | null = null;
  #graph = new LinkGraph();
  /** Relations of the selected slides to the rest of the deck. */
  #relations: Relations = NO_RELATIONS;
  #relationCursor = { to: -1, from: -1 };
  /** Where a Shift click extends the selection from. */
  #selectionAnchor: number | null = null;
  /** The slide selected or moved to last: where the keys move the selection from. */
  #selectionCursor: number | null = null;
  /** Kind of the last pointer that went down in the grid: a finger opens, a mouse selects. */
  #pointer = 'mouse';
  #ratio = pixelRatio();
  /** True when slides have titles; cards then get room for them. */
  #titled = false;
  /** Number of slides under each heading, by heading id. */
  #counts = new Map<number, number>();
  /** Ids of the headings that are groups, in document order. */
  #groups: number[] = [];
  /**
   * Ids of the headings the first fold step puts into `_piled`, in document order: those whose
   * own slides can lie in a pile without a name, and those that can lie in a folder, also
   * without slides of their own.
   */
  #piles: number[] = [];
  /** For folded groups: which of their slides lies on the pile, as an index into their frames. */
  #covers = new Map<number, number>();
  /** How much picture the pages of this PDF show, as far as their signatures were read. */
  #shares = new Map<number, number>();
  /** Folded groups that wait for their cover, and those that were asked for. */
  #coverQueue: Heading[] = [];
  #coverAsked = new Set<number>();
  #coverBusy = false;
  /**
   * What stood at the top of the grid when everything was folded, and the folded set that
   * made: opening everything goes back there while nothing was folded by hand or moved since.
   */
  #beforeFold: { anchor: Pending | null; collapsed: ReadonlySet<number> } | null = null;
  /**
   * What stood at the top of the grid when the slides were folded into piles, where the fold
   * put the pile that took its place, and the sets it made. Folding everything right after goes
   * on from the slide, not from what the row of folders at the top begins with, while nothing
   * was folded by hand or moved since.
   */
  #beforePiles: {
    anchor: Pending | null; kept: Pending | null; collapsed: ReadonlySet<number>; piled: ReadonlySet<number>;
    /** Where the grid stood once the fold was applied. */
    scrollTop: number | null;
  } | null = null;
  /** Frame to keep in view until the structure is complete or the reader scrolls. */
  #follow: number | null = null;
  /** The tile width asked for, before it is limited to what the row allows. */
  #wish = DEFAULT_TILE_WIDTH;
  /**
   * True when whole columns filled the row at the wish when it was set: a change of row width
   * then fills the new row. Null until the wish meets a row.
   */
  #fills: boolean | null = null;
  #wishColumns: number | null = null;
  #zooming = false;
  /** True when `_scrollTop` was set by the viewer and must be written to the grid. */
  #scrollOwned = false;
  #lastQuery = '';
  /** Where the PDF is loaded from: `src`, or the address last given to `reload()`. */
  #url: string | null = null;
  /** Absolute URL of the PDF that is shown. */
  #shownUrl = '';
  /** Text of each frame of the PDF shown, as far as it is read. */
  #texts: string[] = [];
  /** Text, links and pictures of the pages of the PDF shown, kept under `cacheKey`. */
  #facts: PageFacts | null = null;
  /** A place set before the slides were known. */
  #wishPlace: Place | null = null;
  /**
   * A place that was set and holds for a moment: the grid keeps that slide at the top while
   * it settles (headings push in, a scroll bar appears), until the reader scrolls.
   */
  #hold: { place: Place; until: number } | null = null;
  #textsDone = false;
  #swapId = 0;
  readonly #others = new OtherDecks();
  readonly #pictureOf = (deck: Deck): ThumbnailSource | null => this.#others.thumbsOf(deck);

  #resolve(url: string): string {
    return new URL(url, document.baseURI).href;
  }

  #setScroll(top: number): void {
    this._scrollTop = top;
    this.#scrollOwned = true;
  }

  get #scroller(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>('.scroller');
  }

  /**
   * Space between cards for a card width: in proportion to it, so an overview of small
   * cards is dense and large cards get air. A whole number of device pixels, so cards stay
   * on the pixel grid.
   */
  #gapRule = (tileWidth: number): number => {
    const ratio = pixelRatio();
    return Math.round(gapFor(tileWidth, this._narrow ? 12 : 24) * ratio) / ratio;
  };

  get #gap(): number {
    return this.#gapRule(this._tileWidth);
  }

  /** True when whole columns of this width, as far as the row allows it, fill the row. */
  #fillsRow(width: number): boolean {
    return fills(clampZoom(width, this._rowWidth, this.#gapRule), this._rowWidth, this.#gapRule);
  }

  /**
   * The tile width shown for the wish in the present row: a filling zoom takes the whole
   * columns nearest the wish, any other the wish as far as the row allows it.
   */
  #shownWidth(): number {
    const width = this.#fills
      ? fillNearest(this.#wish, this._rowWidth, this.#gapRule, REFIT_SHRINK)
      : clampZoom(this.#wish, this._rowWidth, this.#gapRule);
    return snapToPixels(width);
  }

  /**
   * Height of the slide picture on a card, in CSS pixels: exactly the height of the rendered
   * preview, so that the browser shows it pixel for pixel and does not resample it.
   */
  get #imageHeight(): number {
    const ratio = pixelRatio();
    return Math.max(1, Math.round(this._tileWidth * ratio * (this.#thumbs?.aspect ?? 0.5625))) / ratio;
  }

  get #captionHeight(): number {
    return captionHeightFor(this._tileWidth, this.#titled);
  }

  get #padding(): number {
    return this._narrow ? 12 : 20;
  }

  /** The slide at the top of what is in view. */
  #topFrame(): number | null {
    const anchor = this._model ? this.#anchorAt(0) : null;
    if (!anchor) return null;
    return anchor.kind === 'frame' ? anchor.id : this._model!.headings[anchor.id].frameIndex;
  }

  /** An extension's data changed. */
  #refresh(keepPlace: boolean, show: number | undefined): void {
    if (show !== undefined) {
      this.#setScroll(0);
      this.#pending = { kind: 'frame', id: show, align: 'reveal' };
    } else if (keepPlace) {
      this.#pending ??= this.#anchorAt(0);
    }
    this._extRevision++;
  }

  // ---------------------------------------------------------------- loading

  #setModel(model: DocumentModel): void {
    this._model = model;
    this.#tellExtensions(model);
  }

  /** Gives the extensions the PDF shown now, with this model; null when none is. */
  #tellExtensions(model: DocumentModel | null): void {
    const was = this.#deck;
    const doc = model ? this.#doc : null;
    if (doc !== this.#deckDoc) this.#reading = new Reading();
    this.#deckDoc = doc;
    this.#deck = model && doc ? deckOf({
      url: this.#shownUrl, model, doc, thumbs: this.#thumbs!, reading: this.#reading,
      facts: () => (this.#doc === doc ? this.#facts : null),
    }) : null;
    if (was || this.#deck) this.#extensions.document(this.#deck, was);
  }

  #unload(): void {
    this.#loadId++;
    this.#tellExtensions(null);
    this.#facts?.close();
    this.#facts = null;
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
    this.#searchMatches = null;
    this._query = '';
    this._tagList = null;
    this._pins = new Set();
    this._lightbox = null;
    this._marked = null;
    this._ringed = null;
    this._collapsed = new Set();
    this._piled = new Set();
    this._unfolded = new Set();
    this.#setScroll(0);
    this.#pending = null;
    this.#follow = null;
    this._selected = new Set();
    this.#selectionAnchor = null;
    this.#selectionCursor = null;
    this.#graph = new LinkGraph();
    this._linkCount = 0;
    this.#lastQuery = '';
    this._indexProgress = 0;
    this._structure = 1;
    this.#layout = null;
    this.#texts = [];
    this.#textsDone = false;
    this.#swapId++;
    this.#others.drop();
    const url = this.#url;
    if (!url) {
      this._status = 'idle';
      return;
    }
    this._status = 'loading';
    this._loadProgress = null;
    this._bytes = null;
    try {
      const task = getDocument(this.#documentParams(url));
      this.#task = task;
      task.onProgress = ({ loaded, total }: { loaded: number; total: number }) => {
        // After a reload the PDF shown is another one; this task only finishes its download.
        if (id !== this.#loadId || this.#task !== task || !(total > 0)) return;
        this._loadProgress = Math.min(1, loaded / total);
        this._bytes = total;
      };
      const doc = await task.promise;
      if (id !== this.#loadId) return;
      const pdf = doc as unknown as PdfDocumentLike;
      const { raw, skeleton } = await readSkeleton(pdf);
      const thumbs = await PdfThumbnailSource.create(doc, { enhance: !this.plainPreviews, kept: await keptUnder(this.cacheKey) });
      if (id !== this.#loadId) {
        thumbs.destroy();
        return;
      }
      this.#doc = doc;
      this.#shares = new Map();
      this.#thumbs = thumbs;
      this.#shownUrl = this.#resolve(url);
      thumbs.onReady = () => this.#schedulePaint();

      // Slides first: frames need only the page labels. The headings follow as the targets
      // of the bookmarks become known, which in a large file takes most of the download.
      const frameCount = buildModel({ ...raw, outline: [] }, { structure: this.structure }).frames.length;
      const leafBookmarks = resolveLeafMode(raw, frameCount, this.leafBookmarks);
      const total = skeleton.flat.length;
      // A place set before the slides were known holds while the headings push in: each
      // version of the grid is scrolled there anew, not to where the last one stood.
      if (this.#wishPlace) this.#hold = { place: this.#wishPlace, until: Infinity };
      this.#wishPlace = null;
      const show = (resolved: number) => {
        const outline = resolved >= total ? raw.outline : outlinePrefix(raw.outline, resolved);
        const model = buildModel({ ...raw, outline }, { leafBookmarks, structure: this.structure });
        const held = this.#held(model);
        if (this.#follow !== null) {
          // A slide asked for by link stays in view while headings push in around it.
          this.#pending = { kind: 'frame', id: this.#follow, align: 'reveal' };
        } else if (held) {
          this.#pending = held;
        } else if (this._model) {
          this.#pending ??= this.#anchorAt(0);
        }
        this.#setModel(model);
        this.#titled = model.frames.some((frame) => frame.title !== null);
        this.#counts = countFrames(model);
        this.#groups = model.headings.filter(isGroup).map((heading) => heading.id);
        this.#piles = model.headings.filter((heading) => hasOwnPile(heading) || fitsFolder(heading)).map((heading) => heading.id);
        this.#forgetCovers();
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
      if (this.#hold) this.#hold.until = performance.now() + HOLD_MS;
      this.#follow = null;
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

  /** What PDF.js needs to load a PDF from this address. */
  #documentParams(url: string) {
    const base = scriptBase();
    if (this.workerSrc) GlobalWorkerOptions.workerSrc = this.workerSrc;
    else if (!GlobalWorkerOptions.workerSrc) GlobalWorkerOptions.workerSrc = resolveAsset(base, 'pdf.worker.js');
    return {
      url: this.#resolve(url),
      wasmUrl: resolveAsset(base, 'wasm/'),
      standardFontDataUrl: resolveAsset(base, 'standard_fonts/'),
      iccUrl: resolveAsset(base, 'iccs/'),
      // 64 KiB ranges. Measured through Moodle on a slow line: larger ranges fetch much that
      // the running download delivers anyway and delay the headings.
      rangeChunkSize: 65536,
    };
  }

  /** Reads the slide text in the background, giving way to preview rendering. */
  async #indexText(id: number, doc: PDFDocumentProxy, model: DocumentModel): Promise<void> {
    if (model.frames.length === 0) this._indexProgress = 1;
    const linkCache = new Map<string, number | null>();
    const facts = await PageFacts.open(this.cacheKey);
    if (id !== this.#loadId) {
      facts.close();
      return;
    }
    this.#facts = facts;
    for (const frame of model.frames) {
      if (id !== this.#loadId) return;
      // Reading gives way to previews; what is kept is taken at once.
      if (!facts.knows(frame.pages)) await this.#thumbs?.whenIdle();
      let text = '';
      try {
        text = await facts.frameText(doc, frame.pages);
      } catch {
        // A page without readable text stays searchable by its title.
      }
      if (id !== this.#loadId || !this.#index) return;
      this.#index.setFrameText(frame.index, text);
      this.#texts[frame.index] = text;
      // The same pass collects the links between slides.
      try {
        for (const page of frame.pages) {
          for (const target of await facts.pageLinks(doc, page, linkCache)) {
            this.#graph.add(frame.index, model.frameOfPage[target]);
          }
        }
      } catch {
        // A page whose links cannot be read has none to show.
      }
      if (id !== this.#loadId) return;
      const now = performance.now();
      const done = frame.index === model.frames.length - 1;
      if (done || now - this.#lastIndexUpdate > 400) {
        this.#lastIndexUpdate = now;
        this._indexProgress = this.#index.progress;
        this.#reading.advance(this._indexProgress);
        this._linkCount = this.#graph.size;
        if (this._query.trim() !== '') this.#runQuery();
        // Let the browser handle input between batches.
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
    if (id !== this.#loadId) return;
    facts.flush();
    this.#textsDone = true;
    this.#reading.done(this.#texts);
    // Who wants the version shown before asks for it right away; else nobody will.
    setTimeout(() => {
      if (id === this.#loadId) this.#others.drop();
    }, 0);
  }

  // ---------------------------------------------------------------- reloading

  /**
   * Loads the PDF anew beside the one shown and swaps it in when its slides and headings
   * are known. Until then, and if it fails, the old version stays. Previews are not waited
   * for: the old ones of the slides found again stand in (see `#carryPreviews`).
   */
  async #swap(): Promise<boolean> {
    const swapId = ++this.#swapId;
    const loadId = this.#loadId;
    const live = () => swapId === this.#swapId && loadId === this.#loadId && this.isConnected;
    const url = this.#url!;
    let task: PDFDocumentLoadingTask | null = null;
    let thumbs: PdfThumbnailSource | null = null;
    try {
      task = getDocument(this.#documentParams(url));
      // The length as the server reports it, or, without one, once the whole file is there.
      let bytes: number | null = null;
      let adopted = false;
      task.onProgress = ({ total }: { loaded: number; total: number }) => {
        if (!(total > 0)) return;
        bytes = total;
        if (adopted && live()) this._bytes = total;
      };
      const doc = await task.promise;
      const raw = await readRawDocument(doc as unknown as PdfDocumentLike);
      if (raw.numPages === 0) throw new Error('The PDF has no pages.');
      // A file cut off while it was written may still open; its last page is then missing.
      await doc.getPage(raw.numPages);
      const frameCount = buildModel({ ...raw, outline: [] }, { structure: this.structure }).frames.length;
      const model = buildModel(raw, { leafBookmarks: resolveLeafMode(raw, frameCount, this.leafBookmarks), structure: this.structure });
      thumbs = await PdfThumbnailSource.create(doc, { enhance: !this.plainPreviews, kept: await keptUnder(this.cacheKey) });
      // No wait for previews: those of the slides found again stand in until checked.
      if (!live()) throw new Error('Another load took over.');
      this.#adopt(task, doc, thumbs, model, url);
      this._bytes = bytes;
      adopted = true;
      return true;
    } catch {
      thumbs?.destroy();
      if (task) void task.destroy().catch(() => {});
      // A build may still be writing the file; the next notice brings another try.
      if (live()) this.#say('The new version could not be read. The last one stays.');
      return false;
    }
  }

  /**
   * Puts a new version of the PDF in the place of the one shown. What the reader had set up
   * goes along: each slide is looked up in the new version (see `carryOver`), headings by
   * their path of titles.
   */
  #adopt(task: PDFDocumentLoadingTask, doc: PDFDocumentProxy, thumbs: PdfThumbnailSource, model: DocumentModel, url: string): void {
    const old = this._model!;
    const target = carryOver(old.frames, model.frames);
    const move = (index: number): number => target[index] ?? -1;
    const moveAll = (frames: Iterable<number>): Set<number> => {
      const moved = new Set<number>();
      for (const index of frames) if (move(index) >= 0) moved.add(move(index));
      return moved;
    };
    const pathOf = (heading: Heading): string => headingPath(heading).map((h) => h.title).join('\u0000');
    const headings = new Map<string, number>();
    for (const heading of model.headings) if (!headings.has(pathOf(heading))) headings.set(pathOf(heading), heading.id);
    const moveHeading = (id: number): number => headings.get(pathOf(old.headings[id])) ?? -1;

    // The place in the grid: the slide at the top, else the nearest one that is still there.
    const anchor = this.#anchorAt(0);
    let pending: Pending | null = null;
    if (anchor?.kind === 'frame') {
      let id = move(anchor.id);
      for (let i = anchor.id - 1; id < 0 && i >= 0; i--) id = move(i);
      for (let i = anchor.id + 1; id < 0 && i < old.frames.length; i++) id = move(i);
      if (id >= 0) pending = { ...anchor, id };
    } else if (anchor) {
      // A heading, or the pile of its own slides.
      const id = moveHeading(anchor.id);
      const frame = move(old.headings[anchor.id].frameIndex);
      if (id >= 0) pending = { ...anchor, id };
      else if (frame >= 0) pending = { kind: 'frame', id: frame, align: 'anchor', fraction: 0, offset: anchor.offset };
    }

    const selectionBefore = this.selection;
    const collapsed = new Set<number>();
    for (const id of this._collapsed) if (moveHeading(id) >= 0) collapsed.add(moveHeading(id));
    const piled = new Set<number>();
    for (const id of this._piled) if (moveHeading(id) >= 0) piled.add(moveHeading(id));
    const position = this._lightbox;
    const shown = position ? move(position.frame) : -1;
    // A talk goes on when its slide is gone: at the nearest one before, else after.
    let instead = -1;
    if (position && shown < 0 && this.renderRoot.querySelector('sectile-lightbox')?.presenting) {
      for (let i = position.frame - 1; instead < 0 && i >= 0; i--) instead = move(i);
      for (let i = position.frame + 1; instead < 0 && i < old.frames.length; i++) instead = move(i);
    }

    // Text and links of the slides that stay, so that search and relations do not flicker
    // while the new version is read.
    const index = new SearchIndex(model);
    const texts: string[] = [];
    this.#texts.forEach((text, i) => {
      if (move(i) < 0) return;
      texts[move(i)] = text;
      index.setFrameText(move(i), text);
    });
    const graph = new LinkGraph();
    for (const [from, to] of this.#graph.edges()) if (move(from) >= 0 && move(to) >= 0) graph.add(move(from), move(to));

    // The previews of the slides found again stand in until checked.
    this.#carryPreviews(old, model, target, thumbs);
    // The version shown so far may be what the host compares with next.
    this.#thumbs?.destroy();
    const spare: OtherDeck | null = this.#task && this.#doc ? {
      url: this.#shownUrl, task: this.#task, doc: this.#doc, model: old, texts: this.#texts, read: this.#textsDone,
      facts: this.#facts,
    } : null;
    this.#others.keep(spare);
    if (!spare) this.#facts?.close();
    this.#facts = null;

    const id = ++this.#loadId;
    this.#task = task;
    this.#doc = doc;
    this.#shares = new Map();
    this.#thumbs = thumbs;
    this.#shownUrl = this.#resolve(url);
    thumbs.onReady = () => this.#schedulePaint();
    this.#pending = pending;
    this.#follow = null;
    this.#titled = model.frames.some((frame) => frame.title !== null);
    this.#counts = countFrames(model);
    this.#groups = model.headings.filter(isGroup).map((heading) => heading.id);
    this.#piles = model.headings.filter((heading) => hasOwnPile(heading) || fitsFolder(heading)).map((heading) => heading.id);
    this.#forgetCovers();
    this.#index = index;
    this.#texts = texts;
    this.#textsDone = false;
    this.#graph = graph;
    this._linkCount = graph.size;
    this._collapsed = collapsed;
    this._piled = piled;
    this._unfolded = moveAll(this._unfolded);
    this._marked = this._marked !== null && move(this._marked) >= 0 ? move(this._marked) : null;
    this._ringed = this._ringed !== null && moveHeading(this._ringed) >= 0 ? moveHeading(this._ringed) : null;
    this._lightbox = position && shown >= 0
      ? { frame: shown, step: Math.min(position.step, model.frames[shown].pages.length - 1) }
      : instead >= 0 ? { frame: instead, step: model.frames[instead].pages.length - 1 } : null;
    this._selected = moveAll(this._selected);
    this.#selectionAnchor = this.#selectionAnchor !== null && move(this.#selectionAnchor) >= 0 ? move(this.#selectionAnchor) : null;
    this.#selectionCursor = this.#selectionCursor !== null && move(this.#selectionCursor) >= 0 ? move(this.#selectionCursor) : null;
    this.#searchMatches = index.query(this._query);
    // Pins stay, but only on tags the new version still has.
    const keys = new Set(model.tags.map((tag) => tag.key));
    if ([...this._pins].some((key) => !keys.has(key))) this._pins = new Set([...this._pins].filter((key) => keys.has(key)));
    this._structure = 1;
    this._indexProgress = index.progress;
    this.#layout = null;
    this.#setModel(model);

    const detail: ReadyDetail = { title: model.title, frames: model.frames.length, pages: model.numPages, model };
    this.dispatchEvent(new CustomEvent<ReadyDetail>('loaded', { detail, bubbles: true, composed: true }));
    this.dispatchEvent(new CustomEvent<ReadyDetail>('ready', { detail, bubbles: true, composed: true }));
    if (this.selection !== selectionBefore) this.#announceSelection();
    if (this.deepLinks && position && shown < 0) this.#writeHash({ slide: instead >= 0 ? model.frames[instead].name : null });
    void this.#indexText(id, doc, model);
  }

  /**
   * Hands the previews of the version shown over to the source of the new one, by page of the
   * new version: within a slide found again, step by step from the last one, which is the one
   * the grid shows. A source that makes no previews ahead takes only those in and near view.
   */
  #carryPreviews(old: DocumentModel, model: DocumentModel, target: readonly number[], thumbs: PdfThumbnailSource): void {
    const source = this.#thumbs;
    if (!(source instanceof PdfThumbnailSource)) return;
    let near: Set<number> | null = null;
    if (!thumbs.makesAhead) {
      near = new Set();
      for (const row of this.#visibleRows().rows) {
        if (row.kind !== 'tiles') continue;
        for (const tile of row.tiles) near.add(tile.frame.pages[tile.step]);
        for (const page of this.#coverPages(row)) near.add(page);
      }
    }
    const pageOf = new Map<number, number>();
    old.frames.forEach((frame, i) => {
      const now = target[i] >= 0 ? model.frames[target[i]] : undefined;
      if (!now) return;
      const steps = Math.min(frame.pages.length, now.pages.length);
      for (let s = 1; s <= steps; s++) pageOf.set(frame.pages[frame.pages.length - s], now.pages[now.pages.length - s]);
    });
    const carried = new Map<number, Thumbnail>();
    const left: Thumbnail[] = [];
    for (const [page, thumbnail] of source.handOver()) {
      const to = pageOf.get(page);
      if (to !== undefined && !carried.has(to) && (!near || near.has(page))) carried.set(to, thumbnail);
      else left.push(thumbnail);
    }
    for (const { image } of left) image.width = image.height = 0;
    thumbs.carry(carried);
  }

  /** Carried-over previews of slides shown in the grid that are not checked yet. */
  #countChecking(): number {
    const thumbs = this.#thumbs;
    const layout = this.#layout;
    if (!(thumbs instanceof PdfThumbnailSource) || !layout) return 0;
    const waiting = thumbs.provisionalPages;
    if (waiting.size === 0) return 0;
    let count = 0;
    for (const row of layout.rows) {
      if (row.kind !== 'tiles') continue;
      for (const tile of row.tiles) if (waiting.has(tile.frame.pages[tile.step])) count++;
      for (const page of this.#coverPages(row)) if (waiting.has(page)) count++;
    }
    return count;
  }

  // ---------------------------------------------------------------- other PDFs

  /** Opens another PDF beside the one shown, for `ViewerContext.openDeck`. */
  #openDeck(url: string, cacheKey: string | null): Promise<OpenedDeck> {
    const address = this.#resolve(url);
    return this.#others.open({
      url: address,
      cacheKey,
      params: this.#documentParams(address),
      settings: { leafBookmarks: this._model?.leafBookmarks, structure: this.structure },
      idle: () => this.#thumbs?.whenIdle() ?? Promise.resolve(),
    });
  }

  // ---------------------------------------------------------------- layout and scrolling

  #measure(): void {
    const scroller = this.#scroller;
    if (!scroller) return;
    const narrow = this.clientWidth < 640;
    if (narrow !== this._narrow) this._narrow = narrow;
    if (!this.#mapChosen && this.clientWidth > 0) {
      // No choice from the host or an earlier visit: no map where room is scarce.
      this.#mapChosen = true;
      if (narrow && this._map) {
        // Measure again once the map is gone; the width of the rows depends on it.
        this._map = false;
        return;
      }
    }
    const padding = narrow ? 12 : 20;
    const rowWidth = Math.max(0, scroller.clientWidth - 2 * padding);
    if (Math.abs(rowWidth - this._rowWidth) >= 1) {
      if (!this.#pending) this.#pending = this.#keepAnchor();
      this._rowWidth = rowWidth;
    }
    if (scroller.clientHeight !== this._viewHeight) this._viewHeight = scroller.clientHeight;
    this.#checkBarWrap();
    // A bar above the grid that grows or shrinks (the changes bar taking a second line)
    // pushes the grid down or up. Scroll by as much, so the slides stay where they are on
    // the screen. At the very top there is nothing to hold.
    const offset = scroller.getBoundingClientRect().top - this.getBoundingClientRect().top;
    const shift = this.#gridOffset === null ? 0 : offset - this.#gridOffset;
    this.#gridOffset = offset;
    if (Math.abs(shift) >= 1 && this._scrollTop > 0 && !this.#pending) this.#setScroll(Math.max(0, this._scrollTop + shift));
  }

  #relayout(): void {
    const model = this._model;
    if (!model || !this.#thumbs || this._rowWidth <= 0) {
      this.#layout = null;
      return;
    }
    this.#shown = visibleHeadings(model, this._matches);
    this.#layout = this.#computeLayout(this._matches);
  }

  /** The grid as it is laid out for these matches; `null` lays out the whole deck. */
  #computeLayout(matches: ReadonlySet<number> | null): Layout {
    return computeLayout({
      model: this._model!,
      rowWidth: this._rowWidth,
      tileWidth: this._tileWidth,
      gap: this.#gap,
      aspect: this.#thumbs?.aspect ?? 0.5625,
      imageHeight: this.#imageHeight,
      captionHeight: this.#captionHeight,
      headingHeights: HEADING_HEIGHTS,
      breakHeight: BREAK_HEIGHT,
      laneHeight: this.#trayReach + nameHeightFor(this._tileWidth),
      lanePull: this.#trayReach,
      tabLane: this.#tabLane,
      folders: true,
      collapsed: this._collapsed,
      piled: this._piled,
      unfolded: this._unfolded,
      expandAll: this.overlays === 'expand',
      matches,
      shownHeadings: matches ? this.#shown : null,
      keepEmptySections: this.emptySections === 'keep',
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
    // A point in the space around a row (the padding at the top, the gap below a row) is
    // remembered as that row's edge plus the distance to it.
    const inside = Math.min(row.top + row.height, Math.max(row.top, y));
    const fraction = (inside - row.top) / Math.max(1, row.height);
    offset -= y - inside;
    if (row.kind === 'heading') return { kind: 'heading', id: row.heading.id, align: 'anchor', fraction, offset };
    // A placeholder stands for its section: keep that section's heading in place.
    if (row.kind === 'ghost') {
      return { kind: 'heading', id: row.heading.id, align: 'anchor', fraction: 1, offset: offset - fraction * row.height };
    }
    let column = 0;
    if (clientX !== undefined) {
      const scroller = this.#scroller!;
      const x = clientX - scroller.getBoundingClientRect().left - this.#padding - this.#rowInset(layout);
      column = Math.floor(x / (this._tileWidth + this.#gap));
    }
    const cell = row.cells[Math.min(row.cells.length - 1, Math.max(0, column))];
    // A pile without a name stands for the slides it holds, not for the heading above it. It
    // is kept by the top of the pile, below any lane, where those slides stood (see #pendingRow).
    if (cell.kind === 'stub' && cell.own) {
      const from = row.top + row.lane;
      const height = Math.max(1, row.height - row.lane);
      const at = Math.min(from + height, Math.max(from, y));
      // `offset` was taken to the edge of the row; take it to the edge of the pile instead.
      return { kind: 'pile', id: cell.heading.id, align: 'anchor', fraction: (at - from) / height, offset: offset + at - inside };
    }
    // The stub of a folded group and the placeholder of an empty one stand for their heading.
    if (cell.kind !== 'tile') return { kind: 'heading', id: cell.heading.id, align: 'anchor', fraction, offset };
    return { kind: 'frame', id: cell.tile.frame.index, align: 'anchor', fraction, offset };
  }

  /** The row a pending scroll target stands in; -1 when it is not shown. */
  #pendingRow(pending: Pending, layout: Layout): number {
    if (pending.kind === 'frame') return layout.rowOfFrame[pending.id];
    if (pending.kind === 'heading') return layout.rowOfHeading[pending.id];
    if (layout.rowOfPile[pending.id] >= 0) return layout.rowOfPile[pending.id];
    // The pile was opened: its first slide stands where it stood.
    const first = this._model?.headings[pending.id]?.frames[0];
    return first ? layout.rowOfFrame[first.index] : -1;
  }

  /** Turns a pending scroll target into a scroll position, now that the layout is known. */
  #applyPending(): void {
    const layout = this.#layout;
    if (!layout) return;
    const pending = this.#pending;
    const max = Math.max(0, this.#contentHeight - this._viewHeight);
    if (pending && this._viewHeight > 0) {
      const index = this.#pendingRow(pending, layout);
      if (index >= 0) {
        const row = layout.rows[index];
        const top = row.top + this.#padding;
        if ((pending.kind === 'pile' || (pending.align === 'anchor' && pending.lane)) && row.kind === 'tiles') {
          // A pile is kept by its top below any lane, as are the slides it stands for, so that
          // a lane for the tab of its folder moves neither it nor them.
          const height = Math.max(1, row.height - row.lane);
          this.#setScroll(top + row.lane + (pending.fraction ?? 0) * height - (pending.offset ?? 0));
        } else if (pending.align === 'anchor') {
          this.#setScroll(top + (pending.fraction ?? 0) * row.height - (pending.offset ?? 0));
        } else if (pending.align === 'top') {
          this.#setScroll(top - 4);
        } else if (pending.align === 'centre') {
          this.#setScroll(top - (this._viewHeight - row.height) / 2);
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
    // The fold into piles is in place: remember where, to tell later whether the reader moved.
    const piles = this.#beforePiles;
    if (pending && piles && piles.kept === pending && this._viewHeight > 0) piles.scrollTop = this._scrollTop;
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

  /** Chapter backgrounds that reach into the rendered part of the grid. */
  #visibleBands(): Layout['bands'] {
    const layout = this.#layout;
    if (!layout) return [];
    const buffer = Math.max(200, this._viewHeight * 0.75);
    const top = this._scrollTop - this.#padding - buffer;
    const bottom = this._scrollTop - this.#padding + this._viewHeight + buffer;
    return layout.bands.filter((band) => band.top < bottom && band.top + band.height > top);
  }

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
    const width = Math.round(this.#renderWidth * pixelRatio());
    const top = this._scrollTop - this.#padding;
    const bottom = top + this._viewHeight;
    const inView: number[] = [];
    const nearby: number[] = [];
    for (const row of rows) {
      if (row.kind !== 'tiles') continue;
      const target = row.top + row.height > top && row.top < bottom ? inView : nearby;
      for (const tile of row.tiles) target.push(tile.frame.pages[tile.step]);
      target.push(...this.#coverPages(row));
    }
    const wanted = new Map<number, number>();
    for (const page of inView) wanted.set(page, width);
    for (const page of nearby) if (!wanted.has(page)) wanted.set(page, width);
    thumbs.want(wanted, this.#previewsAhead(wanted, width));
  }

  /**
   * The previews of all other slides shown in the grid, nearest to the view first, to be
   * made while the page is idle: a reader who comes back later finds them there. Not
   * before the text is read and a comparison is done; those serve the search and the flags.
   */
  #previewsAhead(wanted: ReadonlyMap<number, number>, width: number): Map<number, number> {
    const later = new Map<number, number>();
    const layout = this.#layout;
    const comparing = this.#others.busy;
    if (!layout || this._indexProgress < 1 || comparing || this._structure < 1) return later;
    const rows = layout.rows;
    const centre = rowAt(rows, this._scrollTop - this.#padding + this._viewHeight / 2);
    const add = (row: Row | undefined): void => {
      if (row?.kind !== 'tiles') return;
      for (const tile of row.tiles) {
        const page = tile.frame.pages[tile.step];
        if (!wanted.has(page)) later.set(page, width);
      }
      for (const page of this.#coverPages(row)) if (!wanted.has(page)) later.set(page, width);
    };
    for (let distance = 0; centre - distance >= 0 || centre + distance < rows.length; distance++) {
      add(rows[centre + distance]);
      if (distance > 0) add(rows[centre - distance]);
    }
    return later;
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
    const checking = this.#countChecking();
    if (checking !== this._checking) this._checking = checking;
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
      this.#fills = null;
      this._tileWidth = width;
      return;
    }
    this.#zoomChosen = true;
    const next = clampZoom(width, this._rowWidth, this.#gapRule);
    this.#wish = next;
    this.#fills = fills(next, this._rowWidth, this.#gapRule);
    const snapped = this.#shownWidth();
    if (Math.abs(snapped - this._tileWidth) < 0.01) return;
    this.#pending = this.#anchorAt(anchorOffset ?? this._viewHeight / 2, clientX);
    this._tileWidth = snapped;
    storeZoom(next, this.#fills);
    this.#settle();
  }

  /** Renders sharp previews once the tile width has stayed the same for a moment. */
  #settle(): void {
    this.#zooming = true;
    clearTimeout(this.#renderTimer);
    this.#renderTimer = window.setTimeout(() => {
      this.#zooming = false;
      this.#renderWidth = this._tileWidth;
      this.#requestThumbnails();
    }, 180);
  }

  #snap(direction: 'in' | 'out'): void {
    this.#applyZoom(snapZoom(this._tileWidth, this._rowWidth, this.#gapRule, direction));
  }

  #offsetOf(clientY: number): number {
    return clientY - this.#scroller!.getBoundingClientRect().top;
  }

  #onWheel = (event: WheelEvent): void => {
    this.#follow = null;
    this.#hold = null;
    this.#extensions.moved('wheel');
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
    this.#applyZoom(this._tileWidth * Math.exp(-delta * 0.004), this.#offsetOf(event.clientY), event.clientX);
  };

  #onTouchStart = (event: TouchEvent): void => {
    this.#hold = null;
    this.#follow = null;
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

  /** Closes what is open beside the grid; false when nothing was. */
  #closePopovers(): boolean {
    if (this.#surfaces.closePanel(true)) return true;
    if (!(this._options || this._infoOpen || this._tagsOpen)) return false;
    this._options = false;
    this._tagsOpen = false;
    if (this._infoOpen) this.#toggleInfo(false);
    return true;
  }

  #onKeyDown(event: KeyboardEvent): void {
    // The reader moves on: a place that was set holds no longer.
    this.#hold = null;
    this.#follow = null;
    const target = event.composedPath()[0];
    const typing = target instanceof HTMLInputElement && target.type !== 'range';
    if (event.key === 'Escape' && this.#closePopovers()) {
      event.preventDefault();
      return;
    }
    if (typing) {
      if (event.key === 'Escape' && this._query !== '') {
        this._query = '';
        this.#runQuery();
        event.preventDefault();
      }
      return;
    }
    if (this._lightbox) return;
    if (this.#extensions.key(event, 'grid')) {
      event.preventDefault();
      return;
    }
    if ((event.key === 'a' || event.key === 'A') && (event.ctrlKey || event.metaKey) && !event.altKey && this._model) {
      // Select everything that is shown, as in a file manager.
      this.#setSelection(new Set(this.#stepOrder()), this.#selectionAnchor);
      event.preventDefault();
      return;
    }
    // With slides selected, in the grid: the keys of a file manager move the selection.
    const scroller = this.renderRoot.querySelector('.scroller');
    const inGrid = scroller !== null && event.composedPath().includes(scroller);
    if (inGrid && this._selected.size > 0 && !event.metaKey && !event.altKey) {
      if ((event.key === 'c' || event.key === 'C') && event.ctrlKey && !event.shiftKey
        && (this.ownerDocument.defaultView?.getSelection()?.toString() ?? '') === '') {
        // Nothing marked as text: Ctrl+C copies the selection as its range.
        void this.#copySelection();
        event.preventDefault();
        return;
      }
      const move = selectionMoveOf(event);
      if (move) {
        // Also at the end of the grid the key is the selection's: the grid does not scroll away.
        this.#moveSelection(move, event.shiftKey);
        event.preventDefault();
        return;
      }
      if (event.key === 'Enter' && !event.ctrlKey && !event.shiftKey && target === scroller) {
        // The grid itself has the focus, no slide: Enter opens the slide the keys stand on.
        const at = this.#cursor;
        const frame = at === null ? null : this._model?.frames[at];
        if (frame) {
          this.#activate({ frame, step: frame.pages.length - 1, whole: true });
          event.preventDefault();
          return;
        }
      }
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Escape' && !this._tocOpen && this._selected.size > 0) {
      this.#setSelection(new Set(), null);
      event.preventDefault();
      return;
    }
    if (event.key === '+' || event.key === '=') this.#applyZoom(this._tileWidth * 1.2);
    else if (event.key === '-' || event.key === '_') this.#applyZoom(this._tileWidth / 1.2);
    else if (event.key === '/') this.renderRoot.querySelector<HTMLInputElement>('input[type="search"]')?.focus();
    else if (event.key === 'Escape' && this._tocOpen) this.#toggleToc();
    else return;
    event.preventDefault();
  }

  // ---------------------------------------------------------------- sections

  /** Opens or closes the table of contents; on opening, focus moves to the current entry. */
  /**
   * Opens or closes "About this PDF". Opening moves focus into the popover, so that its rows
   * come next for the keyboard; closing gives it back to the button.
   */
  #toggleInfo(open = !this._infoOpen): void {
    const panel = this.renderRoot.querySelector('[data-testid="info"]');
    const inside = panel?.contains((this.renderRoot as ShadowRoot).activeElement) ?? false;
    this._infoOpen = open;
    void this.updateComplete.then(() => {
      if (open) this.renderRoot.querySelector<HTMLElement>('[data-testid="info"]')?.focus({ preventScroll: true });
      else if (inside) this.renderRoot.querySelector<HTMLElement>('[data-testid="info-toggle"]')?.focus({ preventScroll: true });
    });
  }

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
    // While slides are folded into piles, an opened section that can lie in a folder goes back
    // into it rather than onto a folded heading row among the folders.
    if (!this._collapsed.has(heading.id) && this._piled.size > 0 && fitsFolder(heading) && this.#foldBack(heading)) return;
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

  /**
   * What the toolbar's fold button does next. It folds more with each use and then opens
   * everything: the slides into piles (groups and the own slides of sections), then all
   * sections, then all open. Taken from what is folded, not counted, so folding by hand never
   * puts it out of step.
   */
  get #foldStep(): 'piles' | 'all' | 'open' {
    const model = this._model;
    if (!model || model.chapters.length === 0) return 'all';
    // The control stops at the chapters: it never folds a part.
    if (model.chapters.every((heading) => this._collapsed.has(heading.id))) return 'open';
    const unfolded = this.#groups.some((id) => !this._collapsed.has(id)) || this.#piles.some((id) => !this._piled.has(id));
    return unfolded ? 'piles' : 'all';
  }

  /**
   * Folds every group into its stub and the own slides of every section into a pile without
   * a name; a section whose slides all lie in piles then lies in a folder. The row at the top
   * stays where it is: a slide that goes into a pile leaves the pile at its height.
   */
  #foldPiles(): void {
    const model = this._model;
    if (!model) return;
    const anchor = this.#anchorAt(0);
    const owner = anchor?.kind === 'frame' ? model.frames[anchor.id].heading : null;
    // A slide that goes into a pile leaves the pile in its place.
    if (anchor && owner && isGroup(owner)) {
      this.#pending = { kind: 'heading', id: owner.id, align: 'anchor', fraction: anchor.fraction, offset: anchor.offset };
    } else if (anchor?.kind === 'frame' && owner && hasOwnPile(owner) && this.#layout) {
      // The pile is kept by its top: put it where the top of the slide's tile is now.
      const row = this.#layout.rows[this.#layout.rowOfFrame[anchor.id]];
      const lane = row?.kind === 'tiles' ? row.lane : 0;
      const offset = (anchor.offset ?? 0) + lane - (anchor.fraction ?? 0) * (row?.height ?? 0);
      this.#pending = { kind: 'pile', id: owner.id, align: 'anchor', fraction: 0, offset };
    } else {
      this.#pending = anchor;
    }
    this._collapsed = new Set([...this._collapsed, ...this.#groups]);
    this._piled = new Set([...this._piled, ...this.#piles]);
    this.#beforePiles = { anchor, kept: this.#pending, collapsed: this._collapsed, piled: this._piled, scrollTop: null };
  }

  /**
   * The folder a section lies in: the row and the part where it starts. Null when the section
   * has a row of its own or is not shown.
   */
  #folderStart(section: Heading): { row: TilesRow; part: TrayPart } | null {
    const layout = this.#layout;
    const index = layout ? layout.rowOfHeading[section.id] : -1;
    const row = layout && index >= 0 ? layout.rows[index] : null;
    if (!row || row.kind !== 'tiles') return null;
    const part = row.parts.find((p) => p.kind === 'folder' && p.heading === section && p.first);
    return part ? { row, part } : null;
  }

  /**
   * Keeps in place what stood before a section in the row where its folder starts, while the
   * section gets its heading row back: the first thing in that row, by the top of its tiles,
   * or the section's heading at the row's top when its folder started the row.
   */
  #keepBeforeFolder(start: { row: TilesRow; part: TrayPart }): Pending {
    const { row, part } = start;
    const offset = row.top + this.#padding - this._scrollTop;
    if (part.from === 0) return { kind: 'heading', id: part.heading.id, align: 'anchor', fraction: 0, offset };
    return this.#keepFirstCell(row);
  }

  /** Keeps a row of tiles in place by its first cell, below its lane, which may come or go. */
  #keepFirstCell(row: TilesRow): Pending {
    const cell = row.cells[0];
    const below = row.top + this.#padding - this._scrollTop + row.lane;
    if (cell.kind === 'tile') return { kind: 'frame', id: cell.tile.frame.index, align: 'anchor', fraction: 0, offset: below, lane: true };
    if (cell.kind === 'stub' && cell.own) return { kind: 'pile', id: cell.heading.id, align: 'anchor', fraction: 0, offset: below };
    return { kind: 'heading', id: cell.heading.id, align: 'anchor', fraction: 0, offset: below, lane: true };
  }

  /**
   * Puts a section that has its heading row back into its folder: its own slides into their
   * pile, its groups into theirs. What stood before it keeps its place, so the folder rejoins
   * that row where it fits. False when the section shows no heading row.
   */
  #foldBack(section: Heading): boolean {
    const layout = this.#layout;
    const index = layout ? layout.rowOfHeading[section.id] : -1;
    if (!layout || index < 0 || layout.rows[index].kind !== 'heading') return false;
    let before = index - 1;
    while (before >= 0 && layout.rows[before].kind === 'break') before--;
    const row = before >= 0 ? layout.rows[before] : null;
    if (row?.kind === 'tiles') this.#pending = this.#keepFirstCell(row);
    else if (row?.kind === 'heading') {
      this.#pending = { kind: 'heading', id: row.heading.id, align: 'anchor', fraction: 0, offset: row.top + this.#padding - this._scrollTop };
    } else {
      this.#pending = this.#anchorAt(0);
    }
    this._piled = new Set([...this._piled, section.id]);
    this._collapsed = new Set([...this._collapsed, ...section.children.map((child) => child.id)]);
    return true;
  }

  /**
   * Opens a section that lies in a folder, wholly (by the name on its tab) or one of its piles,
   * and gives focus to the first slide that comes out. The section gets its heading row back.
   */
  #openFolder(section: Heading, what: Heading | 'all'): void {
    this.#syncScroll();
    const start = this.#folderStart(section);
    if (start) this.#pending = this.#keepBeforeFolder(start);
    const piled = new Set(this._piled);
    const collapsed = new Set(this._collapsed);
    if (what === 'all' || what === section) piled.delete(section.id);
    if (what === 'all') for (const child of section.children) collapsed.delete(child.id);
    else if (what !== section) collapsed.delete(what.id);
    const opened = what === 'all' ? section : what;
    const first = opened.frames[0] ?? this._model?.frames[opened.frameIndex];
    if (first) this.#focusFrame = first.index;
    this._piled = piled;
    this._collapsed = collapsed;
  }

  /** Opens the pile of a heading's own slides in its place, and gives focus to the first of them. */
  #openPile(heading: Heading): void {
    if (this.#folderStart(heading)) {
      this.#openFolder(heading, heading);
      return;
    }
    this.#syncScroll();
    const layout = this.#layout;
    const index = layout ? layout.rowOfHeading[heading.id] : -1;
    const first = heading.frames[0];
    if (layout && index >= 0) {
      // Keep the heading where it is while the slides take the place of the pile below it.
      this.#pending = {
        kind: 'heading', id: heading.id, align: 'anchor', fraction: 0,
        offset: layout.rows[index].top + this.#padding - this._scrollTop,
      };
    }
    if (first) this.#focusFrame = first.index;
    const next = new Set(this._piled);
    next.delete(heading.id);
    this._piled = next;
  }

  #collapseAll(): void {
    if (!this._model) return;
    // Right after the slides were folded into piles, the slide that stood at the top then: the
    // row of folders there now begins with whatever stands first in it.
    const piles = this.#beforePiles;
    this.#beforePiles = null;
    this.#syncScroll();
    const untouched = piles !== null && piles.collapsed === this._collapsed && piles.piled === this._piled
      && piles.scrollTop !== null && Math.abs(piles.scrollTop - this._scrollTop) < 1;
    const anchor = untouched ? piles.anchor : this.#anchorAt(0);
    // Every heading but the parts: their dividers stay, above the folded rows of their
    // chapters. A part folded by hand stays folded.
    const collapsed = new Set(this._model.headings
      .filter((heading) => heading.rank > 0 || this._collapsed.has(heading.id)).map((heading) => heading.id));
    this.#beforeFold = { anchor, collapsed };
    this._collapsed = collapsed;
    this.#setScroll(0);
  }

  #expandAll(): void {
    this.#syncScroll();
    const before = this.#beforeFold;
    this.#beforeFold = null;
    // Back to where the reader was before everything was folded, unless they moved or folded
    // by hand since: any of that made another set, or left the top.
    const untouched = before !== null && before.collapsed === this._collapsed && this._scrollTop < 1;
    this.#pending = untouched && before.anchor ? before.anchor : this.#anchorAt(0);
    this._collapsed = new Set();
    this._piled = new Set();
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
    // Among several groups or folders in a row, a ring says which one was meant. A section
    // with a row of its own gets none; the ring is drawn only where a row of tiles holds it.
    this._ringed = isGroup(heading) || fitsFolder(heading) ? heading.id : null;
    if (this._narrow) this._tocOpen = false;
    this.requestUpdate();
  }

  /** Makes a frame visible: opens collapsed sections, drops a filter that hides it, scrolls. */
  #reveal(frameIndex: number, options: { mark?: boolean; focus?: boolean; centre?: boolean } = {}): void {
    const model = this._model;
    if (!model) return;
    this.#syncScroll();
    const frame = model.frames[frameIndex];
    const next = new Set(this._collapsed);
    for (let h = frame.heading; h; h = h.parent) next.delete(h.id);
    if (next.size !== this._collapsed.size) this._collapsed = next;
    // A slide in a pile without a name: the pile opens.
    if (frame.heading && this._piled.has(frame.heading.id)) {
      const piled = new Set(this._piled);
      piled.delete(frame.heading.id);
      this._piled = piled;
    }
    if (this._matches && !this._matches.has(frameIndex)) {
      // Hidden: by "related only", by an extension, by the search, or by several. Lift what hides it.
      if (this.relatedOnly) this.relatedOnly = false;
      this.#extensions.lift(frameIndex);
      if (this.#searchMatches && !this.#searchMatches.has(frameIndex)) {
        this._query = '';
        this.#runQuery();
      }
      this.#applyFilter();
    }
    this.#extensions.moved('reveal');
    if (options.mark) this._marked = frameIndex;
    if (this._structure < 1) this.#follow = frameIndex;
    this.#pending = { kind: 'frame', id: frameIndex, align: options.centre ? 'centre' : 'reveal', focus: options.focus };
    this.requestUpdate();
  }

  // ---------------------------------------------------------------- search

  /** Empties the search field and puts the cursor into it, for the next search. */
  #clearSearch(): void {
    window.clearTimeout(this.#queryTimer);
    this._query = '';
    this.#runQuery();
    void this.updateComplete.then(() => this.renderRoot.querySelector<HTMLInputElement>('.search > input')?.focus());
  }

  #onSearchInput(event: Event): void {
    this._query = (event.target as HTMLInputElement).value;
    if ((this._model?.tags.length ?? 0) > 0) this.#readTagWord(event.target as HTMLInputElement);
    clearTimeout(this.#queryTimer);
    this.#queryTimer = window.setTimeout(() => this.#runQuery(), 120);
  }

  #runQuery(): void {
    clearTimeout(this.#queryTimer);
    const index = this.#index;
    const model = this._model;
    if (!index || !model) return;
    const matches = index.query(this._query);
    const before = this.#searchMatches;
    const same = matches === null
      ? before === null
      : before !== null && matches.size === before.size && [...matches].every((i) => before.has(i));
    const typed = this._query.trim() !== this.#lastQuery;
    this.#lastQuery = this._query.trim();
    if (same) return;
    if (typed) {
      // A new query starts at the top with every section open: a folded section must not
      // hide a match. Results that only grow as slide text arrives keep the reader's place.
      if (matches !== null && this._collapsed.size > 0) this._collapsed = new Set();
      if (matches !== null && this._piled.size > 0) this._piled = new Set();
      this.#pending = null;
      this.#setScroll(0);
    } else {
      this.#pending = this.#anchorAt(0);
    }
    this.#searchMatches = matches;
    this.#applyFilter();
    const count = matches ? matches.size : model.frames.length;
    this.dispatchEvent(new CustomEvent<FilterDetail>('filter', {
      detail: { query: this._query.trim(), count, total: model.frames.length },
      bubbles: true, composed: true,
    }));
  }

  /**
   * Works out which slides are shown: what the search lets through, and with "related
   * only" among those just the selected slides and their relations. Returns true when that
   * changed.
   */
  /** The sentence of an extension's filter that left nothing. */
  #emptyNote: string | null = null;

  #applyFilter(): boolean {
    let shown = this.#searchMatches;
    if (this.relatedOnly && this._selected.size > 0) {
      const circle = new Set([...this._selected, ...this.#relations.to, ...this.#relations.from]);
      if (shown) for (const index of circle) if (!shown.has(index)) circle.delete(index);
      shown = circle;
    }
    const through = throughFilters(shown, this.#extensions.filters());
    this.#emptyNote = through.empty;
    shown = through.shown as Set<number> | null;
    const before = this._matches;
    const same = shown === null
      ? before === null
      : before !== null && shown.size === before.size && [...shown].every((i) => before.has(i));
    if (same) return false;
    this._matches = shown;
    return true;
  }

  #toggleRelatedOnly(): void {
    this.relatedOnly = !this.relatedOnly;
    // Keep the selection in view while the grid shrinks or grows around it.
    if (this._selected.size > 0) {
      this.#pending = { kind: 'frame', id: Math.min(...this._selected), align: this.relatedOnly ? 'reveal' : 'centre' };
      if (this.relatedOnly) this.#setScroll(0);
    }
  }

  // ---------------------------------------------------------------- selecting and lightbox

  /** A click on a card: selects, as in a file manager. A finger tap opens instead. */
  #onTileClick(event: MouseEvent, tile: TileSpec): void {
    if (this.#pointer === 'touch') {
      this.#activate(tile);
      return;
    }
    // The second click of a double click changes nothing more; the slide then opens.
    if (event.detail > 1 && !event.ctrlKey && !event.metaKey && !event.shiftKey) return;
    this.#clickSelect(tile.frame.index, event.ctrlKey || event.metaKey, event.shiftKey);
  }

  #onTileKey(event: KeyboardEvent, tile: TileSpec): void {
    if (event.altKey || event.metaKey) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      this.#activate(tile);
    } else if (event.key === ' ') {
      // Space selects without leaving the keyboard: alone it toggles, with Shift it extends.
      event.preventDefault();
      this.#clickSelect(tile.frame.index, !event.shiftKey, event.shiftKey);
    }
  }

  #clickSelect(frameIndex: number, toggle: boolean, extend: boolean): void {
    const next = clickSelection(this._selected, this.#selectionAnchor, frameIndex, { toggle, extend }, this.#stepOrder());
    this.#setSelection(next.selected, next.anchor);
    this.#selectionCursor = frameIndex;
  }

  /**
   * The slide the keys move the selection from: the one selected or moved to last, else the
   * anchor of a range, else the first selected slide. Null without a selection.
   */
  get #cursor(): number | null {
    if (this._selected.size === 0) return null;
    const layout = this.#layout;
    const shown = (index: number | null): index is number => index !== null && !!layout && layout.rowOfFrame[index] >= 0;
    if (shown(this.#selectionCursor)) return this.#selectionCursor;
    if (shown(this.#selectionAnchor) && this._selected.has(this.#selectionAnchor)) return this.#selectionAnchor;
    return [...this._selected].sort((a, b) => a - b).find(shown) ?? null;
  }

  /** The grid as the keys see it: its rows of slides, and where sections and chapters start. */
  #selectionGround(): SelectionGround | null {
    const model = this._model;
    const layout = this.#layout;
    if (!model || !layout) return null;
    const rows: (number | null)[][] = [];
    const sectionStarts = new Set<number>();
    const chapterStarts = new Set<number>();
    let section: Heading | null | undefined;
    let chapter: Heading | null | undefined;
    for (const row of layout.rows) {
      if (row.kind !== 'tiles') continue;
      rows.push(row.cells.map((cell) => (cell.kind === 'tile' ? cell.tile.frame.index : null)));
      for (const tile of row.tiles) {
        // The section of a slide: its nearest heading that is no subsection.
        let own = tile.frame.heading;
        while (own && own.rank > 2) own = own.parent;
        const above = chapterOf(own);
        if (own !== section) sectionStarts.add(tile.frame.index);
        if (above !== chapter) chapterStarts.add(tile.frame.index);
        section = own;
        chapter = above;
      }
    }
    const scroller = this.renderRoot.querySelector<HTMLElement>('.scroller');
    const pageRows = Math.max(1, Math.floor((scroller?.clientHeight ?? 0) / (layout.tileHeight + this.#gap)));
    return { rows, sectionStarts, chapterStarts, pageRows };
  }

  /**
   * Moves the selection by a key, as in a file manager: alone the slide moved to is selected,
   * with `extend` (Shift) everything from the anchor to it. The slide comes into view and
   * takes the focus. False when there is no slide that way.
   */
  #moveSelection(move: SelectionMove, extend: boolean): boolean {
    const from = this.#cursor;
    const ground = from === null ? null : this.#selectionGround();
    if (from === null || !ground) return false;
    const target = moveTarget(from, move, ground);
    if (target === null) return false;
    const order = ground.rows.flat().filter((index): index is number => index !== null);
    const anchor = this.#selectionAnchor !== null && order.includes(this.#selectionAnchor) ? this.#selectionAnchor : from;
    const next = clickSelection(this._selected, anchor, target, { toggle: false, extend }, order);
    this.#setSelection(next.selected, next.anchor);
    this.#selectionCursor = target;
    this.#reveal(target, { focus: true });
    return true;
  }

  #setSelection(selected: Set<number>, anchor: number | null): void {
    this.#selectionAnchor = anchor;
    this.#selectionCursor = anchor;
    const same = selected.size === this._selected.size && [...selected].every((index) => this._selected.has(index));
    if (same) return;
    this._selected = selected;
    // Without a selection there is nothing to be related to.
    if (selected.size === 0 && this.relatedOnly) this.relatedOnly = false;
    // The mark of a slide reached by link has done its work once the reader starts selecting.
    this._marked = null;
    this._ringed = null;
    this.#announceSelection();
  }

  /** Tells the address and the host page which slides are selected now. */
  #announceSelection(): void {
    const model = this._model;
    if (!model) return;
    const frames = [...this._selected].sort((a, b) => a - b);
    if (this.deepLinks) this.#writeHash({ selection: formatRanges(model.frames.map((f) => f.name), frames, ',') });
    this.dispatchEvent(new CustomEvent<SelectionDetail>('selectionchange', {
      detail: {
        labels: frames.map((index) => model.frames[index].name), text: this.selection, frames,
      },
      bubbles: true, composed: true,
    }));
  }

  /**
   * A click on "links to" or "linked from": goes to the next of those slides, round and
   * round. With Shift they all join the selection instead.
   */
  #followRelation(kind: 'to' | 'from', select: boolean): void {
    const frames = [...this.#relations[kind]].sort((a, b) => a - b);
    if (frames.length === 0) return;
    if (select) {
      this.#setSelection(new Set([...this._selected, ...frames]), this.#selectionAnchor);
      return;
    }
    const next = (this.#relationCursor[kind] + 1) % frames.length;
    this.#reveal(frames[next], { centre: true });
    // The cursor is reset whenever the relations are worked out anew; set it after that.
    void this.updateComplete.then(() => { this.#relationCursor[kind] = next; });
  }

  #toggleChangesBar(): void {
    // The bar takes height from the grid: keep what is in view where it is.
    this.#pending = this.#anchorAt(0);
    this._changesOpen = !this._changesOpen;
    if (!this._changesOpen) this.#surfaces.closeBarPanel();
    storeFlag(CHANGES_STORAGE_KEY, this._changesOpen);
    this.dispatchEvent(new CustomEvent<BarToggleDetail>('bartoggle', {
      detail: { open: this._changesOpen }, bubbles: true, composed: true,
    }));
  }

  #toggleSelectionPanel(): void {
    this._selectionOpen = !this._selectionOpen;
    storeFlag(SELECTION_STORAGE_KEY, this._selectionOpen);
  }

  async #copySelection(): Promise<void> {
    const text = this.selection;
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      copied = legacyCopy(text, document.body);
    }
    this.#say(copied ? `Copied: ${text}` : text);
  }

  /** Opens a slide: fires `select` and, unless the host cancels it, shows the lightbox. */
  #activate(tile: TileSpec): void {
    const { frame, step } = tile;
    const event = new CustomEvent<SelectDetail>('select', {
      detail: { frameIndex: frame.index, step, pageIndex: frame.pages[step], pageLabel: frame.label, title: frame.title },
      bubbles: true, composed: true, cancelable: true,
    });
    if (!this.dispatchEvent(event)) return;
    this._lightbox = { frame: frame.index, step };
    if (this.deepLinks) this.#writeHash({ slide: frame.name });
  }

  #onExtensionKey(event: CustomEvent<KeyboardEvent>): void {
    if (this.#extensions.key(event.detail, 'lightbox')) event.preventDefault();
  }

  #onNavigate(event: CustomEvent<LightboxPosition>): void {
    this._lightbox = event.detail;
    if (this.deepLinks && this._model) this.#writeHash({ slide: this._model.frames[event.detail.frame].name });
  }

  #closeLightbox(): void {
    const position = this._lightbox;
    if (!position) return;
    this._lightbox = null;
    // The address named the open slide; closed, it would only mark that slide on the next visit.
    if (this.deepLinks) this.#writeHash({ slide: null });
    // A single selected slide follows the reader to the slide they left the lightbox on;
    // a selection of several slides is kept as it is.
    if (this._selected.size === 1 && !this._selected.has(position.frame)) {
      this.#setSelection(new Set([position.frame]), position.frame);
    }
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
    const model = this._model;
    if (!model) return;
    const { slide, selection } = readFragment(window.location.hash, this.#fragmentStyle);
    const selected = selection === null ? new Set<number>() : parseRanges(selection, model.frames.map((f) => f.name));
    const same = selected.size === this._selected.size && [...selected].every((index) => this._selected.has(index));
    if (!same) {
      // From the address, not from a click: no need to write it back.
      this._selected = selected;
      this.#selectionAnchor = null;
      this.#selectionCursor = null;
    }
    if (slide !== null) {
      if (!this.goTo(slide)) this.#say(`Slide ${slide} was not found.`);
    } else if (selected.size > 0 && !same) {
      this.#reveal(Math.min(...selected));
    }
  }

  get #fragmentStyle(): LinkFragment {
    return this.linkFragment === 'query' ? 'query' : 'own';
  }

  /** Address of this page with a link to one slide, keeping the selection out of it. */
  #linkTo(label: string): string {
    const url = new URL(window.location.href);
    url.hash = writeFragment(url.hash, { slide: label, selection: null }, this.#fragmentStyle);
    return url.href;
  }

  /** Changes the slide or the selection in the address, leaving the other part as it is. */
  #writeHash(change: { slide?: string | null; selection?: string | null }): void {
    try {
      const url = new URL(window.location.href);
      url.hash = writeFragment(url.hash, { ...readFragment(url.hash, this.#fragmentStyle), ...change }, this.#fragmentStyle);
      history.replaceState(history.state, '', url.href);
    } catch {
      // Some embedding contexts forbid changing the address; the link button still works.
    }
  }

  async #copyLink(frameIndex: number): Promise<void> {
    const frame = this._model?.frames[frameIndex];
    if (!frame) return;
    const link = this.#linkTo(frame.name);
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

  /** Why the grid is empty. */
  #emptyWords(): string | TemplateResult {
    const query = this._query.trim();
    if (query === '') {
      if (this.#emptyNote !== null) return this.#emptyNote;
    }
    return html`No slide matches “${query}”.
      ${this._indexProgress < 1 ? ' Slide text is still being read.' : ''}`;
  }

  #renderSelection(): TemplateResult {
    return renderSelectionPanel({
      size: this._selected.size, text: this.selection, relations: this.#relations, relatedOnly: this.relatedOnly,
      hide: () => this.#toggleSelectionPanel(), clear: () => this.#setSelection(new Set(), null), copy: () => void this.#copySelection(),
      follow: (kind, select) => this.#followRelation(kind, select), toggleRelated: () => this.#toggleRelatedOnly(),
    });
  }

  protected render() {
    const model = this._model;
    const layout = this.#layout;
    const { rows } = this.#visibleRows();
    const crumbs = this.#crumbs();
    const current = crumbs[crumbs.length - 1] ?? null;
    const hasOverlays = model?.frames.some((frame) => frame.pages.length > 1) ?? false;
    const hasHeadings = (model?.headings.length ?? 0) > 0;
    const range = zoomRange(Math.max(1, this._rowWidth), this.#gapRule);
    const inset = layout ? this.#rowInset(layout) : 0;
    const mapView = this.#mapView();
    const foldStep = this.#foldStep;
    const foldName = foldStep === 'open' ? 'Expand all sections' : foldStep === 'piles' ? 'Fold slides into piles' : 'Collapse all sections';
    const downloadName = this._bytes === null ? 'Download PDF' : `Download PDF (${formatSize(this._bytes)})`;
    const tagged = (model?.tags.length ?? 0) > 0;

    return html`
      <div class="root ${this._narrow ? 'narrow' : ''}" @keydown=${this.#onKeyDown}>
        <div class="bar" role="group" aria-label="Viewer controls">
          <slot name="toolbar-start"></slot>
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
          <div class="search ${this.#searchStatus() === '' ? '' : 'has-status'} ${this._query === '' ? '' : 'filled'}">
            <span class="search-icon" aria-hidden="true">${icons.search}</span>
            <input type="search" placeholder="Search slides" aria-label="Search slides" data-testid="search"
              .value=${this._query} @input=${this.#onSearchInput} ?disabled=${!model}
              role=${tagged ? 'combobox' : nothing} aria-autocomplete=${tagged ? 'list' : nothing}
              aria-expanded=${tagged ? (this._tagList ? 'true' : 'false') : nothing}
              aria-controls=${tagged ? 'tag-list' : nothing}
              aria-activedescendant=${this._tagList ? `tag-option-${this._tagList.highlight}` : nothing}
              @keydown=${tagged ? this.#onTagListKey : nothing}
              @keyup=${tagged ? this.#onSearchCaret : nothing} @click=${tagged ? this.#onSearchCaret : nothing}
              @blur=${() => { if (this._tagList) this._tagList = null; }} />
            ${this._tagList && model ? this.#renderTagList(model, this._tagList) : nothing}
            <span class="search-status" data-testid="search-status">${this.#searchStatus()}</span>
            ${this._query === '' ? nothing : html`
              <button class="search-clear" data-testid="search-clear" aria-label="Clear the search"
                title="Clear the search and type a new one" @click=${() => this.#clearSearch()}>${icons.close}</button>`}
            <button class="search-options" data-testid="search-options" aria-label="Search options and syntax"
              title="Search options and syntax" aria-expanded=${this._options ? 'true' : 'false'}
              @click=${() => { this._options = !this._options; }}>${icons.options}</button>
          </div>
          ${tagged ? this.#renderTagButton(model!) : nothing}
          <div class="zoom">
            <button class="tool" aria-label="Zoom out" title="Zoom out to the next full row" data-testid="zoom-out"
              ?disabled=${!layout || this._tileWidth <= range.min + 1} @click=${() => this.#snap('out')}>
              ${icons.minus}
            </button>
            <input type="range" min="0" max="1" step="0.001" aria-label="Zoom" data-testid="zoom-slider"
              .value=${String(zoomToSlider(Math.max(range.min, this._tileWidth), range))} ?disabled=${!layout}
              @input=${(event: Event) =>
                this.#applyZoom(sliderToZoom(Number((event.target as HTMLInputElement).value), range))} />
            <button class="tool" aria-label="Zoom in" title="Zoom in to the next full row" data-testid="zoom-in"
              ?disabled=${!layout || this._tileWidth >= range.max - 1} @click=${() => this.#snap('in')}>
              ${icons.plus}
            </button>
          </div>
          <span class="divider" aria-hidden="true"></span>
          ${hasHeadings ? html`
            <button class="tool" data-testid="collapse-all" data-step=${foldStep} aria-label=${foldName} title=${foldName}
              @click=${() => (foldStep === 'open' ? this.#expandAll() : foldStep === 'piles' ? this.#foldPiles() : this.#collapseAll())}>
              ${foldStep === 'open' ? icons.expand : foldStep === 'piles' ? icons.foldGroups : icons.collapse}
            </button>` : nothing}
          ${this._selected.size > 0 ? html`
            <button class="tool counted" data-testid="selection-toggle" aria-expanded=${this._selectionOpen ? 'true' : 'false'}
              aria-label="Selection: ${this._selected.size} ${this._selected.size === 1 ? 'slide' : 'slides'}"
              title="${this._selected.size} ${this._selected.size === 1 ? 'slide' : 'slides'} selected: show or hide the panel"
              @click=${() => this.#toggleSelectionPanel()}>${icons.selection}<span class="count">${this._selected.size}</span></button>` : nothing}
          ${this.#renderBarButton()}
          <button class="tool" data-testid="minimap-toggle" aria-pressed=${this._map ? 'true' : 'false'}
            aria-label="Map of the deck" title="Map of the deck" ?disabled=${!layout}
            @click=${() => this.#toggleMap()}>${icons.map}</button>
          ${hasOverlays ? html`
            <button class="tool" data-testid="overlays-toggle" aria-pressed=${this.overlays === 'expand' ? 'true' : 'false'}
              aria-label="Show every overlay step" title="Show every overlay step"
              @click=${() => { this.#pending = this.#anchorAt(0); this.overlays = this.overlays === 'expand' ? 'collapse' : 'expand'; }}>
              ${icons.layers}
            </button>` : nothing}
          <button class="tool" data-testid="info-toggle" aria-expanded=${this._infoOpen ? 'true' : 'false'}
            aria-label="About this PDF" title="About this PDF" ?disabled=${!layout || !model}
            @click=${() => this.#toggleInfo()}>${icons.info}</button>
          ${this.src && !this.noDownload ? html`
            <a class="tool" href=${this.src} download=${this.fileName ?? ''} aria-label=${downloadName} title=${downloadName}
              data-testid="download">${icons.download}</a>` : nothing}
        </div>

        ${this.#renderBar()}

        <div class="body">
          ${this._tocOpen && model
            ? guard([model, current, this.#shown, this.tocNumbers], () => this.#renderToc(model, current))
            : nothing}
          <div class="scroller" tabindex="-1" @scroll=${this.#onScroll}
            @pointerdown=${(event: PointerEvent) => {
              this.#pointer = event.pointerType || 'mouse';
              this.#follow = null;
              if (this._narrow && this._tocOpen) this._tocOpen = false;
              if (this._options) this._options = false;
              if (this._tagsOpen) this._tagsOpen = false;
              if (!(event.target as Element).closest?.('[aria-haspopup]')) this.#surfaces.closePanel(false);
              if (this._infoOpen) this._infoOpen = false;
            }}>
            ${this._status === 'loading' ? html`
              <div class="message" role="status">Loading${this._loadProgress !== null
                ? html` ${Math.round(this._loadProgress * 100)} %` : '…'}</div>` : nothing}
            ${this._status === 'error' ? html`
              <div class="message error" role="alert">This PDF could not be shown. ${this._error}</div>` : nothing}
            ${layout && layout.rows.length === 0 && this._matches && this._matches.size === 0 ? html`
              <div class="message" role="status" data-testid="empty">
                ${this.#emptyWords()}
              </div>` : nothing}
            <div class="sheet" style="height:${this.#contentHeight}px">
              ${this.#visibleBands().map((band) => html`
                <div class="band" data-chapter=${band.index}
                  style="top:${band.top + this.#padding}px;height:${band.height}px;background:var(--_chapter-${band.index % CHAPTER_COLOURS});border-left-color:var(--_chapter-strong-${band.index % CHAPTER_COLOURS})"></div>`)}
              ${repeat(rows, (row) => rowKey(row), (row) => this.#renderRow(row, inset))}
              ${this.#renderRing(inset)}
            </div>
          </div>
          ${this._map ? html`
            <sectile-minimap class="map" data-testid="minimap"
              .geometry=${this.#mapGeometry}
              .viewTop=${mapView.top}
              .viewHeight=${mapView.height}
              @seek=${(event: CustomEvent<number>) => this.#onMapSeek(event.detail)}
            ></sectile-minimap>` : nothing}
          <!-- Panels that pop out of the toolbar share one row at the top right of the grid:
               same distance from the toolbar, same gap, never on top of each other. -->
          <div class="popovers ${this._map ? 'beside-map' : ''}">
          ${this._selected.size > 0 && model && this._selectionOpen ? this.#renderSelection() : nothing}
        ${this.#surfaces.renderPanel()}
          ${this._options ? this.#renderOptions() : nothing}
          ${this._tagsOpen && tagged ? this.#renderTagPanel(model!) : nothing}
          ${this._infoOpen && model
            ? guard([model, this._bytes, this._structure, this.src], () => this.#renderInfo(model))
            : nothing}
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
          .pictureOf=${this.#pictureOf}
          .revision=${this._extRevision} .parts=${this.#extensions.lightboxParts()} .extensionStyles=${this.#extensions.styleSheets()} @ext-key=${this.#onExtensionKey}
          @navigate=${this.#onNavigate}
          @close=${this.#closeLightbox}
          @copy-link=${(event: CustomEvent<number>) => this.#copyLink(event.detail)}
        ></sectile-lightbox>
      </div>
    `;
  }


  /** The button of the bar, with a share for what the element itself puts into it and each extension's. */
  #renderBarButton(): TemplateResult | typeof nothing {
    const entries = this.#surfaces.entries();
    return entries.length === 0 ? nothing : renderBarButton(entries, this._changesOpen, () => this.#toggleChangesBar());
  }

  /**
   * The bar below the toolbar: the sections of extensions, and what the host page put at its
   * end. It shows when there is either.
   */
  #renderBar(): TemplateResult {
    const entries = this.#surfaces.entries();
    return html`
      <div class="changes" data-testid="changes" role="group" aria-label=${barName(entries)}
        ?hidden=${!this._changesOpen || entries.length === 0}>
      ${this.#surfaces.renderSections()}
        <span class="grow"></span>
      ${this.#surfaces.renderActions()}
      </div>`;
  }

  /**
   * Whether a group in the bar starts a line of its own; the line between it and the one
   * before is then dropped. Set by hand: the template never binds this attribute.
   */
  #checkBarWrap(): void {
    const groups = [...this.renderRoot.querySelectorAll<HTMLElement>('.changes > .bar-group')];
    for (const [i, group] of groups.entries()) {
      if (i > 0) group.toggleAttribute('data-wrapped', group.offsetTop > groups[i - 1].offsetTop + 2);
      else group.removeAttribute('data-wrapped');
    }
  }


  /**
   * The visible part of the grid in the map's own layout. Without a search the two layouts
   * are one. Under a search the map shows the whole deck: the frame then spans from the
   * first to the last slide that is visible in the filtered grid.
   */
  #mapView(): { top: number; height: number } {
    const layout = this.#layout;
    const map = this.#mapLayout;
    if (!layout || !map || map === layout) return { top: this._scrollTop, height: this._viewHeight };
    const top = this._scrollTop - this.#padding;
    const bottom = top + this._viewHeight;
    let first = -1;
    let last = -1;
    for (let i = layout.rows.length ? rowAt(layout.rows, top) : 0; i < layout.rows.length; i++) {
      const row = layout.rows[i];
      if (row.top >= bottom) break;
      if (row.kind !== 'tiles' || row.tiles.length === 0 || row.top + row.height <= top) continue;
      if (first === -1) first = row.tiles[0].frame.index;
      last = row.tiles[row.tiles.length - 1].frame.index;
    }
    const from = first >= 0 ? map.rowOfFrame[first] : -1;
    const to = last >= 0 ? map.rowOfFrame[last] : -1;
    if (from < 0 || to < 0) return { top: 0, height: 0 };
    const start = map.rows[from].top + this.#padding;
    return { top: start, height: map.rows[to].top + map.rows[to].height + this.#padding - start };
  }

  /** The reader pointed at a place in the map: `position` is a scroll position in the map's layout. */
  #onMapSeek(position: number): void {
    this.#follow = null;
    this.#extensions.moved('wheel');
    const layout = this.#layout;
    const map = this.#mapLayout;
    if (!layout || !map || map === layout || !this._matches) {
      this.#setScroll(position);
      return;
    }
    // The map shows the whole deck, the grid only the matches: go to the match nearest to
    // the slide in the middle of where the frame was put.
    const middle = position + this.#mapView().height / 2 - this.#padding;
    let wanted = -1;
    for (let i = map.rows.length ? rowAt(map.rows, middle) : 0; i < map.rows.length && wanted < 0; i++) {
      const row = map.rows[i];
      if (row.kind === 'tiles' && row.tiles.length > 0) wanted = row.tiles[0].frame.index;
    }
    if (wanted < 0) wanted = this._model ? this._model.frames.length - 1 : 0;
    let best = -1;
    for (const index of this._matches) {
      if (layout.rowOfFrame[index] < 0) continue;
      if (best < 0 || Math.abs(index - wanted) < Math.abs(best - wanted)) best = index;
    }
    if (best < 0) return;
    this.#pending = { kind: 'frame', id: best, align: 'centre' };
    this.requestUpdate();
  }

  #toggleMap(): void {
    this.#pending = this.#anchorAt(0);
    this._map = !this._map;
    this.#mapChosen = true;
    storeFlag(MAP_STORAGE_KEY, this._map);
  }

  #renderInfo(model: DocumentModel): TemplateResult {
    return renderInfo({
      model, name: model.title ?? this.fileName ?? fileNameOf(this.src), bytes: this._bytes, structure: this._structure,
      go: (heading) => {
        if (this._narrow) this._infoOpen = false;
        this.#scrollToHeading(heading);
      },
    });
  }

  // ---------------------------------------------------------------- tags

  /** The tag button beside the search box, with the number of tags in the query or pinned. */
  #renderTagButton(model: DocumentModel): TemplateResult {
    const parsed = this.#index?.parse(this._query) ?? null;
    const active = model.tags.filter((tag) => this._pins.has(tag.key) || (parsed !== null && tagState(parsed, tag.key) !== null)).length;
    const name = `Tags of the slides${active > 0 ? `: ${active} in use` : ''}`;
    return html`
      <button class="tool ${active > 0 ? 'counted' : ''}" data-testid="tags-toggle" aria-label=${name} title=${name}
        aria-expanded=${this._tagsOpen ? 'true' : 'false'}
        @click=${() => { this._tagsOpen = !this._tagsOpen; }}>${icons.tag}${active > 0
          ? html`<span class="count" data-testid="tags-count">${active}</span>` : nothing}</button>`;
  }

  /**
   * A click on a chip: a tag in the query goes, with all its terms; any other is added, or
   * left out with Alt. The query text stays the one filter.
   */
  #onChip(tag: Tag, leaveOut: boolean): void {
    const index = this.#index;
    if (!index) return;
    const state = tagState(index.parse(this._query), tag.key);
    this._query = state ? removeTagTerms(this._query, tag.key) : addTagTerm(this._query, tag.key, leaveOut);
    this.#runQuery();
  }

  /** Opens, narrows or closes the tag list for the word at the caret. */
  #readTagWord(input: HTMLInputElement): void {
    const value = input.value;
    const caret = input.selectionStart ?? value.length;
    const start = value.lastIndexOf(' ', caret - 1) + 1;
    const space = value.indexOf(' ', caret);
    const end = space < 0 ? value.length : space;
    const word = /^(-?)#(\S*)$/.exec(value.slice(start, end));
    if (!word || this.#tagEntries(word[2]).length === 0) {
      if (this._tagList) this._tagList = null;
      return;
    }
    const same = this._tagList && this._tagList.start === start && this._tagList.typed === word[2];
    this._tagList = { start, end, minus: word[1] === '-', typed: word[2], highlight: same ? this._tagList!.highlight : 0 };
  }

  /** The tags whose key or label begins with what was typed after the #, in the deck's order. */
  #tagEntries(typed: string): Tag[] {
    const begins = typed.toLowerCase();
    return (this._model?.tags ?? []).filter((tag) => tag.key.startsWith(begins) || tag.label.toLowerCase().startsWith(begins));
  }

  #onSearchCaret = (event: Event): void => {
    if (event instanceof KeyboardEvent && !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    this.#readTagWord(event.target as HTMLInputElement);
  };

  /** Arrow keys, Enter and Escape for the tag list while it is open. */
  #onTagListKey = (event: KeyboardEvent): void => {
    const list = this._tagList;
    if (!list) return;
    const entries = this.#tagEntries(list.typed);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const step = event.key === 'ArrowDown' ? 1 : -1;
      this._tagList = { ...list, highlight: (list.highlight + step + entries.length) % entries.length };
    } else if (event.key === 'Enter') {
      const tag = entries[list.highlight];
      if (tag) this.#pickTag(tag, event.target as HTMLInputElement);
    } else if (event.key === 'Escape') {
      // The list closes; the query stays. The next Escape clears the search, as before.
      this._tagList = null;
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  };

  /** Puts `#key ` (or `-#key `) in place of the word being typed. */
  #pickTag(tag: Tag, input: HTMLInputElement | null): void {
    const list = this._tagList;
    if (!list) return;
    const term = `${list.minus ? '-' : ''}#${tag.key} `;
    const before = this._query.slice(0, list.start);
    const after = this._query.slice(list.end).replace(/^ +/, '');
    this._query = before + term + after;
    this._tagList = null;
    this.#runQuery();
    const caret = before.length + term.length;
    void this.updateComplete.then(() => {
      const field = input ?? this.renderRoot.querySelector<HTMLInputElement>('.search > input');
      if (!field) return;
      field.value = this._query;
      field.focus();
      field.setSelectionRange(caret, caret);
    });
  }

  #togglePin(key: string): void {
    const pins = new Set(this._pins);
    if (pins.has(key)) pins.delete(key);
    else pins.add(key);
    this._pins = pins;
  }

  /**
   * The edge along the bottom of a card or pile with pinned tags: a segment per pinned tag
   * among these, in the order of the deck's tags, at most three.
   */
  #renderPinEdge(keys: Iterable<string>): TemplateResult | typeof nothing {
    if (this._pins.size === 0 || !this._model) return nothing;
    const carried = new Set(keys);
    const pinned = this._model.tags.filter((tag) => this._pins.has(tag.key) && carried.has(tag.key)).slice(0, 3);
    if (pinned.length === 0) return nothing;
    return html`<span class="pin-edge" data-testid="pin-edge" data-tags=${pinned.map((tag) => tag.key).join(' ')}
      aria-hidden="true">${pinned.map((tag) => html`<i style=${tagStyle(tag.key)}></i>`)}</span>`;
  }

  /** The keys of the tags the slides of a pile carry. */
  #pileTags(heading: Heading): Set<string> {
    const keys = new Set<string>();
    if (this._pins.size > 0) for (const frame of framesUnder(heading)) for (const key of frame.tags) keys.add(key);
    return keys;
  }

  #tagTotalsMemo: { model: DocumentModel; totals: Map<string, number> } | null = null;

  /** The frames that carry each tag: the largest count its chip can show. */
  #tagTotals(model: DocumentModel): Map<string, number> {
    if (this.#tagTotalsMemo?.model === model) return this.#tagTotalsMemo.totals;
    const totals = new Map<string, number>();
    for (const frame of model.frames) for (const key of frame.tags) totals.set(key, (totals.get(key) ?? 0) + 1);
    this.#tagTotalsMemo = { model, totals };
    return totals;
  }

  #tagCountsMemo: { index: SearchIndex; query: string; progress: number; counts: Map<string, number> } | null = null;

  /** What each chip counts under the current query, kept until query or slide text change. */
  #tagCounts(): Map<string, number> {
    const index = this.#index;
    if (!index) return new Map();
    const memo = this.#tagCountsMemo;
    if (memo && memo.index === index && memo.query === this._query && memo.progress === this._indexProgress) return memo.counts;
    const counts = index.tagCounts(this._query);
    this.#tagCountsMemo = { index, query: this._query, progress: this._indexProgress, counts };
    return counts;
  }

  #renderTagList(model: DocumentModel, list: TagList): TemplateResult {
    // Counted against the query without the word being typed: what picking an entry gives.
    const rest = `${this._query.slice(0, list.start)} ${this._query.slice(list.end)}`;
    return renderTagList({
      model, list, entries: this.#tagEntries(list.typed), counts: this.#index?.tagCounts(rest) ?? new Map<string, number>(),
      pick: (tag) => this.#pickTag(tag, null),
    });
  }

  #renderTagPanel(model: DocumentModel): TemplateResult {
    return renderTagPanel({
      model, counts: this.#tagCounts(), totals: this.#tagTotals(model), parsed: this.#index?.parse(this._query) ?? null,
      pins: this._pins, chip: (tag, leaveOut) => this.#onChip(tag, leaveOut), pin: (key) => this.#togglePin(key),
    });
  }

  #searchStatus(): string {
    const model = this._model;
    return model ? searchStatus({
      total: model.frames.length, found: this.#searchMatches?.size ?? null, narrow: this._narrow,
      read: this._indexProgress, checking: this._checking,
    }) : '';
  }

  /** Heading path of the first thing visible in the grid. */
  #crumbs(): Heading[] {
    const layout = this.#layout;
    if (!layout || layout.rows.length === 0) return [];
    const row = contentRow(layout.rows, rowAt(layout.rows, this._scrollTop - this.#padding + 12));
    if (!row) return [];
    return headingPath(rowOwner(row));
  }

  #renderToc(model: DocumentModel, current: Heading | null): TemplateResult {
    return renderToc({
      model, current, shown: this.#shown, matches: this._matches, counts: this.#counts, pages: this.tocNumbers === 'pages',
      go: (heading) => this.#scrollToHeading(heading),
      goPart: (frame) => {
        this.#reveal(frame, { mark: true });
        if (this._narrow) this._tocOpen = false;
      },
    });
  }

  #renderOptions(): TemplateResult {
    return renderOptions(this._model?.tags[0] ?? null, this.emptySections === 'keep', (keep) => {
      this.#pending = this.#anchorAt(0);
      this.emptySections = keep ? 'keep' : 'hide';
    });
  }

  #renderRow(row: Row, inset: number): TemplateResult {
    const top = row.top + this.#padding;
    if (row.kind === 'heading') {
      const { heading } = row;
      const deco = this.#decorateGroup(heading, 'row', row.collapsed);
      const button = html`
        <button class="heading-button" data-fk="h${heading.id}" aria-expanded=${row.collapsed ? 'false' : 'true'}
          data-count=${this.#counts.get(heading.id) ?? 0} aria-label=${heading.title + deco.label}
          @click=${() => this.#toggleHeading(heading)}>
          <span class="chevron ${row.collapsed ? '' : 'open'}">${icons.chevron}</span>
          <span class="heading-text">${heading.title}</span>
          ${deco.at('caption')}
        </button>`;
      const style = `top:${top}px;height:${row.height}px;left:${this.#padding}px;right:${this.#padding}px`;
      return headingElement(this.#elementLevel(heading), `row heading rank-${Math.min(6, heading.rank)}`, style, heading.id, button);
    }
    if (row.kind === 'ghost') {
      const width = this._tileWidth;
      return html`
        <div class="row tiles" style="top:${top}px;left:${this.#padding + inset}px" data-ghost=${row.heading.id}>
          <div class="ghost" style="width:${width}px;height:${row.height}px">
            <span>No match in this section</span>
          </div>
        </div>`;
    }
    if (row.kind === 'break') {
      return html`<div class="row break" role="separator"
        style="top:${top}px;height:${row.height}px;left:${this.#padding}px;right:${this.#padding}px"></div>`;
    }
    // The cells in their columns; before the first cell of each part of a group, its name, and
    // of a section in a folder, the folder with the name on its tab.
    const items: { key: string; view: TemplateResult }[] = [];
    let next = 0;
    let folder: TrayPart | null = null;
    row.cells.forEach((cell, column) => {
      const part = row.parts[next];
      if (part && part.from === column) {
        next++;
        if (part.kind === 'folder') {
          items.push({ key: `y${part.heading.id}`, view: this.#renderSectionFolder(row, part) });
          if (row.lane > 0) items.push({ key: `n${part.heading.id}`, view: this.#renderFolderTab(row, part) });
        } else {
          items.push({ key: `y${part.heading.id}`, view: this.#renderTray(row, part) });
          // A row wholly inside its group has no lane: nothing to name, the tray goes on.
          if (row.lane > 0) items.push({ key: `n${part.heading.id}`, view: this.#renderGroupName(row, part) });
        }
        folder = part.kind === 'folder' ? part : null;
      }
      if (folder && column > folder.to) folder = null;
      // A pile without a name lies in a folder: its section's, or one of its own.
      if (cell.kind === 'stub' && cell.own && !folder) items.push({ key: `f${cell.heading.id}`, view: this.#renderFolder(row, column, cell.heading) });
      items.push({ key: cellKey(cell), view: this.#renderCell(cell, row.height - row.lane, folder !== null) });
    });
    return html`
      <div class="row tiles" style="top:${top}px;left:${this.#padding + inset}px;gap:${this.#gap}px;padding-top:${row.lane}px">
        ${repeat(items, (item) => item.key, (item) => item.view)}
      </div>`;
  }

  /**
   * How far a tray reaches beyond its tiles, on every side: three eighths of the space
   * between tiles. Two trays side by side, or one above the other, so leave a quarter of
   * that space between them, the same across and down (4 px of 16, never less than 2).
   */
  get #trayReach(): number {
    return Math.max(1, Math.floor((this.#gap * 3) / 8));
  }

  /** Height of the tab of a folder, above the folder's reach. */
  get #tabHeight(): number {
    return this.#trayReach + 1;
  }

  /**
   * Height of the lane above a row whose pile without a name needs room for its folder's tab
   * and no names: the tab and the reach above the pile, less the 7 px a heading's button
   * leaves free above the bottom of its row, and 2 px to spare.
   */
  get #tabLane(): number {
    return Math.max(0, this.#trayReach + this.#tabHeight + 2 - 7);
  }

  /**
   * Where a tray begins above the top of its row. A row with a lane holds the space above
   * the names itself; a row without one, wholly inside its group, reaches up into the gap.
   */
  #trayTop(row: TilesRow): number {
    return row.lane > 0 ? 0 : -this.#trayReach;
  }

  /**
   * Where the tray of a part begins and ends, from the left edge of its row, and how far it
   * reaches into the space around the tiles: as far at an end of the group as where the group
   * is cut at a line break, so all trays begin and end in line with the columns.
   */
  #trayBox(part: TrayPart): { start: number; end: number; reach: number } {
    const reach = this.#trayReach;
    const { left, width } = this.#partBox(part);
    return {
      start: left - reach,
      end: left + width + reach,
      reach,
    };
  }

  /** The ring around the group that was jumped to: one line around all the parts of its tray. */
  #renderRing(inset: number): TemplateResult | typeof nothing {
    const layout = this.#layout;
    const id = this._ringed;
    const from = layout && id !== null ? layout.rowOfHeading[id] ?? -1 : -1;
    if (!layout || id === null || from < 0) return nothing;
    const rects: TrayRect[] = [];
    const left = this.#padding + inset;
    for (let i = from; i < layout.rows.length; i++) {
      const row = layout.rows[i];
      const part = row.kind === 'tiles' ? row.parts.find((p) => p.heading.id === id) : undefined;
      if (row.kind !== 'tiles' || !part) break;
      const { start, end, reach } = this.#trayBox(part);
      rects.push({
        left: left + start, right: left + end,
        top: row.top + this.#padding + this.#trayTop(row), bottom: row.top + this.#padding + row.height + reach,
        openLeft: !part.first, openRight: !part.last, joined: part.joined >= 0,
      });
    }
    // A group in a section's folder has no tray: the ring goes round its pile.
    const row = layout.rows[from];
    const column = rects.length === 0 && row.kind === 'tiles'
      ? row.cells.findIndex((cell) => cell.kind === 'stub' && cell.heading.id === id) : -1;
    if (column >= 0 && row.kind === 'tiles') {
      const reach = this.#trayReach;
      const x = left + column * (this._tileWidth + this.#gap);
      const y = row.top + this.#padding + row.lane;
      rects.push({
        left: x - reach, right: x + this._tileWidth + reach, top: y - reach, bottom: y + row.height - row.lane + reach,
        openLeft: false, openRight: false, joined: false,
      });
    }
    if (rects.length === 0) return nothing;
    // The picture is as high as the group; the line may stand out of it by its own width.
    const top = rects[0].top;
    const path = trayOutline(rects.map((rect) => ({ ...rect, top: rect.top - top, bottom: rect.bottom - top })), TRAY_RADIUS);
    return html`<svg class="ring" data-ring=${id} aria-hidden="true"
      style="top:${top}px;height:${rects[rects.length - 1].bottom - top}px"><path d=${path}></path></svg>`;
  }

  /** Left edge and width of a part of a group, from the left edge of its row. */
  #partBox(part: TrayPart): { left: number; width: number } {
    const pitch = this._tileWidth + this.#gap;
    return { left: part.from * pitch, width: (part.to - part.from) * pitch + this._tileWidth };
  }

  /**
   * The tray of a group in one row: a surface around the names and the tiles, reaching the
   * same distance beyond them on every side. Its corners are rounded where the group begins
   * and ends, square where it is cut at a line break.
   */
  #renderTray(row: TilesRow, part: TrayPart): TemplateResult {
    const gap = this.#gap;
    const pitch = this._tileWidth + gap;
    const { start, end, reach } = this.#trayBox(part);
    const joined = part.joined >= 0;
    const r = (round: boolean) => (round ? `${TRAY_RADIUS}px` : '0');
    const radius = `${r(part.first)} ${r(part.last && !joined)} ${r(part.last)} ${r(part.first && !part.joinsNext)}`;
    // Between two rows of one group lies what lies between any two trays: the join fills it.
    const join = joined
      ? `;--_join-left:${(part.joined === part.from ? start : part.joined * pitch - reach) - start}px;--_join-height:${gap - 2 * reach}px`
      : '';
    const top = this.#trayTop(row);
    return html`<div class="tray ${joined ? 'joined' : ''}" aria-hidden="true" data-tray=${part.heading.id}
      style="left:${start}px;top:${top}px;width:${end - start}px;height:${row.height + reach - top}px;border-radius:${radius}${join}"></div>`;
  }

  /**
   * The folder of a pile without a name: a surface in the hue of its chapter, reaching as far
   * beyond the pile as a tray does on every side, with a tab without text at its top left.
   */
  #renderFolder(row: TilesRow, column: number, heading: Heading): TemplateResult {
    const reach = this.#trayReach;
    const left = column * (this._tileWidth + this.#gap) - reach;
    const chapter = this.#chapterColour(heading);
    const style = `left:${left}px;top:${row.lane - reach}px;width:${this._tileWidth + 2 * reach}px;`
      + `height:${row.height - row.lane + 2 * reach}px;--_tab:${this.#tabHeight}px;--_strong:var(--_chapter-strong-${chapter})`;
    return html`<div class="folder" aria-hidden="true" data-folder=${heading.id} style=${style}></div>`;
  }

  /**
   * The level of a heading's element: its rank, a chapter an `h1`; in a deck with parts one
   * deeper, so that a part is the `h1` and a chapter an `h2`.
   */
  #elementLevel(heading: Heading): number {
    return Math.min(6, Math.max(1, heading.rank + (this._model?.parts ? 1 : 0)));
  }

  /** Index of a heading's chapter among the chapter colours. */
  #chapterColour(heading: Heading): number {
    return this._model ? Math.max(0, chapterIndex(this._model, heading)) % CHAPTER_COLOURS : 0;
  }

  /**
   * The folder of a section in one row: the surface of a pile without a name, as long as the
   * section's piles in this row and reaching as far beyond them as a tray. Where the tab with
   * the name stands on it, the folder begins below the tab; elsewhere it fills the lane as a
   * tray does, joined to its part in the row above.
   */
  #renderSectionFolder(row: TilesRow, part: TrayPart): TemplateResult {
    const gap = this.#gap;
    const pitch = this._tileWidth + gap;
    const { start, end, reach } = this.#trayBox(part);
    const joined = part.joined >= 0;
    const tab = row.lane > 0 && !joined;
    const r = (round: boolean) => (round ? `${TRAY_RADIUS}px` : '0');
    const radius = `${r(part.first && !tab)} ${r(part.last && !joined)} ${r(part.last)} ${r(part.first && !part.joinsNext)}`;
    const join = joined
      ? `;--_join-left:${(part.joined === part.from ? start : part.joined * pitch - reach) - start}px;--_join-height:${gap - 2 * reach}px`
      : '';
    const top = tab ? row.lane - reach : this.#trayTop(row);
    const style = `left:${start}px;top:${top}px;width:${end - start}px;height:${row.height + reach - top}px;`
      + `border-radius:${radius};--_strong:var(--_chapter-strong-${this.#chapterColour(part.heading)})${join}`;
    return html`<div class="folder section ${joined ? 'joined' : ''}" aria-hidden="true" data-section-folder=${part.heading.id}
      style=${style}></div>`;
  }

  /**
   * The tab of a section's folder in the lane above its first piles: its heading, which opens
   * the whole section. As wide as the name needs, no wider than the folder. Where the folder goes
   * on in a row that has a lane, the name again, set back and no heading.
   */
  #renderFolderTab(row: TilesRow, part: TrayPart): TemplateResult {
    const { heading } = part;
    const { start, end, reach } = this.#trayBox(part);
    const line = row.lane - reach;
    const size = line < 20 ? 'small' : '';
    const colour = `--_strong:var(--_chapter-strong-${this.#chapterColour(heading)})`;
    if (part.joined >= 0 || !part.first) {
      // On the folder, which fills the lane here: the name again, as for a group.
      const { left, width } = this.#partBox(part);
      const clear = Math.max(1, Math.round(reach * 0.6));
      const style = `left:${left}px;top:${reach - clear}px;width:${width}px;height:${line}px;line-height:${line}px`;
      const view = html`↳ ${heading.title}`;
      return part.joined >= 0
        ? html`<div class="group-name again ${size}" style=${style} aria-hidden="true" title=${heading.title} data-again=${heading.id}>${view}</div>`
        : html`<div class="folder-tab again ${size}" style="left:${start}px;max-width:${end - start}px;height:${line + 1}px;${colour}"
            aria-hidden="true" title=${heading.title} data-again=${heading.id}>${view}</div>`;
    }
    const deco = this.#decorateGroup(heading, 'tab', true);
    const button = html`
      <button class="heading-button" data-fk="h${heading.id}" aria-expanded="false"
        data-count=${this.#counts.get(heading.id) ?? 0} aria-label=${heading.title + deco.label} title=${heading.title}
        @click=${() => this.#openFolder(heading, 'all')}>
        <span class="chevron">${icons.chevron}</span>
        <span class="heading-text">${heading.title}</span>
        ${deco.at('caption')}
      </button>`;
    const narrow = end - start < NAME_COUNT_MIN_WIDTH ? 'no-count' : '';
    const style = `left:${start}px;max-width:${end - start}px;height:${line + 1}px;${colour}`;
    return headingElement(this.#elementLevel(heading), `folder-tab rank-${Math.min(6, heading.rank)} ${size} ${narrow}`, style, heading.id, button);
  }

  /**
   * The name of a group in the lane above its first tiles: its heading, which folds it.
   * Where the group goes on after a line break, the name again, set back and no heading.
   */
  #renderGroupName(row: TilesRow, part: TrayPart): TemplateResult {
    const { heading } = part;
    const { left, width } = this.#partBox(part);
    // The lane: the line the names stand on, and the tray's reach in addition. Most of that
    // lies between the name and the slides below it, so the letters stay clear of the frame;
    // the rest lies above the name.
    const reach = this.#trayReach;
    const line = row.lane - reach;
    const clear = Math.max(1, Math.round(reach * 0.6));
    const style = `left:${left}px;top:${reach - clear}px;width:${width}px;height:${line}px;line-height:${line}px`;
    const size = line < 20 ? 'small' : '';
    if (!part.first) {
      return html`<div class="group-name again ${size}" style=${style} aria-hidden="true" title=${heading.title}
        data-again=${heading.id}>↳ ${heading.title}</div>`;
    }
    const collapsed = this._collapsed.has(heading.id);
    const deco = this.#decorateGroup(heading, 'name', collapsed);
    const button = html`
      <button class="heading-button" data-fk="h${heading.id}" aria-expanded=${collapsed ? 'false' : 'true'}
        data-count=${this.#counts.get(heading.id) ?? 0} aria-label=${heading.title + deco.label} title=${heading.title}
        @click=${() => this.#toggleHeading(heading)}>
        <span class="chevron ${collapsed ? '' : 'open'}">${icons.chevron}</span>
        <span class="heading-text">${heading.title}</span>
        ${deco.at('caption')}
      </button>`;
    const narrow = width < NAME_COUNT_MIN_WIDTH ? 'no-count' : '';
    return headingElement(this.#elementLevel(heading), `group-name rank-${Math.min(6, heading.rank)} ${size} ${narrow}`, style, heading.id, button);
  }

  /** A cell of a row; `inFolder` when it lies in the folder of a section. */
  #renderCell(cell: Cell, height: number, inFolder = false): TemplateResult {
    if (cell.kind === 'tile') return this.#renderTile(cell.tile);
    const width = this._tileWidth;
    if (cell.kind === 'ghost') {
      return html`
        <div class="ghost" style="width:${width}px;height:${height}px" data-ghost=${cell.heading.id}>
          <span>No match in this section</span>
        </div>`;
    }
    // A folded group: a pile with one of its slides on top. A click opens it; the name in the
    // lane above is the control for the keyboard. A pile without a name has none above it, so
    // it is the control itself.
    const { heading } = cell;
    const frames = heading.frames;
    const cover = this.#coverFrame(heading);
    // A sheet every 2 px behind the slide, one for each further slide: at most three, and no
    // more than stay on the tray, a pixel inside its edge.
    const sheets = Math.max(0, Math.min(3, frames.length - 1, Math.floor((this.#trayReach - 1) / 2)));
    const section = !cell.own && inFolder ? heading.parent : null;
    return renderPile({
      heading, cover, sheets, width, imageHeight: this.#imageHeight, captionHeight: this.#captionHeight,
      decided: frames.length === 1 || this.#covers.has(heading.id),
      pins: this.#renderPinEdge(this.#pileTags(heading)),
      deco: this.#decorateGroup(heading, 'pile', true),
      kind: section ? 'folder' : cell.own ? 'own' : 'group',
      open: section ? () => this.#openFolder(section, heading) : cell.own ? () => this.#openPile(heading) : () => this.#toggleHeading(heading),
    });
  }

  /** A new reading of the outline: the groups are others, their covers are found anew. */
  #forgetCovers(): void {
    this.#covers = new Map();
    this.#coverAsked = new Set();
    this.#coverQueue = [];
  }

  /** Asks for the covers of the folded groups near the view that have none yet. */
  #wantCovers(): void {
    if (this._structure < 1 || !this.#doc) return;
    for (const row of this.#visibleRows().rows) {
      if (row.kind !== 'tiles') continue;
      for (const cell of row.cells) {
        // One slide is its own cover.
        if (cell.kind !== 'stub' || cell.heading.frames.length < 2) continue;
        const { id } = cell.heading;
        if (this.#covers.has(id) || this.#coverAsked.has(id)) continue;
        this.#coverAsked.add(id);
        this.#coverQueue.push(cell.heading);
      }
    }
    if (!this.#coverBusy && this.#coverQueue.length > 0) void this.#findCovers();
  }

  /**
   * Finds, group by group, the slide that shows the most picture: reads the picture
   * signature of each slide (kept by content where the PDF has a key), one page at a time,
   * behind scrolling and the previews.
   */
  async #findCovers(): Promise<void> {
    const doc = this.#doc;
    const model = this._model;
    if (!doc || !model) return;
    // Another PDF or another reading of its outline since: these groups are no longer shown.
    const stale = () => this.#doc !== doc || this._model !== model;
    this.#coverBusy = true;
    try {
      for (let heading = this.#coverQueue.shift(); heading; heading = this.#coverQueue.shift()) {
        const shares: number[] = [];
        for (const frame of heading.frames) {
          const page = frame.pages[frame.pages.length - 1];
          let share = this.#shares.get(page);
          if (share === undefined) {
            const signature = this.#facts ? await this.#facts.picture(doc, page) : await renderPictureSignature(doc, page);
            if (stale()) return;
            share = pictureShare(signature);
            this.#shares.set(page, share);
            await new Promise((resolve) => setTimeout(resolve, 0));
            if (stale()) return;
          }
          shares.push(share);
        }
        this.#covers.set(heading.id, coverOf(shares, coverStartOf(heading)));
        this.requestUpdate();
      }
    } finally {
      this.#coverBusy = false;
    }
  }

  /**
   * The slide that lies on a pile: the first with a title of its own (an overview a template
   * inserted has none), until another is found to show clearly more picture.
   */
  #coverFrame(heading: Heading): Frame {
    return heading.frames[this.#covers.get(heading.id) ?? coverStartOf(heading)] ?? heading.frames[0];
  }

  /** The pages shown on the piles of a row: the last step of each cover. */
  #coverPages(row: Row): number[] {
    if (row.kind !== 'tiles') return [];
    const pages: number[] = [];
    for (const cell of row.cells) {
      if (cell.kind !== 'stub') continue;
      const cover = this.#coverFrame(cell.heading);
      pages.push(cover.pages[cover.pages.length - 1]);
    }
    return pages;
  }

  #decorate(target: Target): Decorated {
    return decorated(this.#extensions.decorate(target));
  }

  /** A pile, tab, name or row of a heading, standing for its own slides (a pile) or all under it. */
  #decorateGroup(heading: Heading, as: 'pile' | 'tab' | 'name' | 'row', folded: boolean): Decorated {
    return this.#decorate({
      kind: 'group', heading, folded, as,
      get frames() { return as === 'pile' ? heading.frames : framesUnder(heading); },
    });
  }

  #renderTile(tile: TileSpec): TemplateResult {
    const { frame, step, whole } = tile;
    const steps = frame.pages.length;
    const page = frame.pages[step];
    const width = this._tileWidth;
    const imageHeight = this.#imageHeight;
    const name = `Slide ${frame.label}${frame.title ? `: ${frame.title}` : ''}${whole ? '' : `, step ${step + 1} of ${steps}`}`;
    const key = `${frame.index}-${step}`;
    const caption = this.#captionHeight;
    const selected = this._selected.has(frame.index);
    const linkTo = this.#relations.to.has(frame.index);
    const linkFrom = this.#relations.from.has(frame.index);
    // Small cards show the page label only; the title is in the tooltip.
    const size = caption <= 26 ? 'small' : 'large';
    const only = whole ? null : step;
    const deco = this.#decorate({ kind: 'slide', frame, step: only, small: size === 'small' });
    return html`
      <div class="tile ${size} ${this._marked === frame.index ? 'marked' : ''} ${selected ? 'selected' : ''} ${linkTo ? 'link-to' : ''} ${linkFrom ? 'link-from' : ''} ${deco.class}" style="width:${width}px;--_image-height:${imageHeight}px" ${dataAttributes(deco.data)}
        data-frame=${frame.index} data-label=${frame.label} data-step=${step}>
        ${deco.at('strip')}${deco.at('picture')}
        <button class="thumb" data-fk="t${key}" style="height:${imageHeight}px" aria-label=${name + deco.label} title=${frame.title ?? frame.label}
          aria-pressed=${selected ? 'true' : 'false'}
          @click=${(event: MouseEvent) => this.#onTileClick(event, tile)}
          @dblclick=${() => { if (this.#pointer !== 'touch') this.#activate(tile); }}
          @keydown=${(event: KeyboardEvent) => this.#onTileKey(event, tile)}
          @mousedown=${(event: MouseEvent) => { if (event.shiftKey) event.preventDefault(); }}>
          <canvas class="preview" data-page=${page}></canvas>
        </button>
        ${this.deepLinks ? html`
          <button class="copy" data-fk="c${key}" aria-label="Copy link to slide ${frame.label}" title="Copy link to this slide"
            @click=${() => this.#copyLink(frame.index)}>${icons.link}</button>` : nothing}
        <div class="caption" style="height:${caption}px">
          <span class="label">${frame.label}</span>
          <span class="title" title=${frame.parts.length > 1 ? frame.parts.join('\n') : frame.title ?? ''}>${frame.title ?? ''}</span>
          ${deco.at('caption')}
          ${linkTo ? html`<span class="tag to" data-testid="tag-to" title="The selection links to this slide">${icons.arrowOut}</span>` : nothing}
          ${linkFrom ? html`<span class="tag from" data-testid="tag-from" title="This slide links to the selection">${icons.arrowIn}</span>` : nothing}
          ${steps > 1 ? html`
            <button class="badge" data-fk="b${key}" data-testid="steps-badge"
              aria-label=${whole ? `Show the ${steps} steps of slide ${frame.label}` : `Hide the steps of slide ${frame.label}`}
              title=${whole ? `${steps} steps: show them` : 'Hide the steps'}
              aria-expanded=${whole ? 'false' : 'true'}
              ?disabled=${this.overlays === 'expand'}
              @click=${() => this.#toggleUnfold(frame)}>${icons.layers}${whole ? steps : `${step + 1}/${steps}`}</button>` : nothing}
        </div>
        ${this.#renderPinEdge(frame.tags)}
        ${deco.at('edge')}
      </div>`;
  }

  static styles = [theme, ...viewerStyles];
}

/** Folder of the running script; the worker and decoder files lie beside it. */
function scriptBase(): string {
  return import.meta.url;
}

customElements.define('sectile-viewer', SectileViewer);

declare global {
  interface HTMLElementTagNameMap {
    'sectile-viewer': SectileViewer;
  }
}
