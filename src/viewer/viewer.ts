import { LitElement, html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { guard } from 'lit/directives/guard.js';
import {
  findFrame,
  type DocumentModel, type LeafBookmarks, type ModelSettings, type RawOutlineItem,
} from '../core/model.js';
import { type LinkFragment } from '../core/fileparam.js';
import { theme } from './theme.js';
import { viewerStyles } from './viewer.styles.js';
import './lightbox/lightbox.js';
import type { Place, SourceInput } from './details.js';
import { Panels } from './panels.js';
import { renderPopovers } from './popovers.js';
import { iconMarkup } from './pieces.js';
import { createContext, type ContextSource } from './context.js';
import type { Extension, ShownPage } from './extension.js';
import { ExtensionHost, adoptSheets } from './host.js';
import { Surfaces } from './surfaces.js';
import { Address } from './address.js';
import { Tags } from './tags.js';
import { Zoom } from './zoom.js';
import { Previews } from './previews.js';
import { Folds } from './folds.js';
import { GridView } from './view.js';
import { Scrolling } from './scroll.js';
import { DeckMap } from './map.js';
import { Settings } from './settings.js';
import { Navigate } from './navigate.js';
import { Search } from './search.js';
import { SlideText } from './textindex.js';
import { Reload } from './reload.js';
import { PdfDocument } from './document.js';
import { Grid } from './grid.js';
import { Missing } from './missing.js';
import type { PdfFacts } from '../core/features.js';
import { Trays } from './trays.js';
import { Toolbar } from './toolbar.js';
import { SlideSelection } from './selection.js';
import { Opening } from './opening.js';
import type { ViewerParts } from './parts.js';
import { isTextField } from './util.js';

/**
 * `<sectile-viewer src="deck.pdf">` shows a PDF as a zoomable grid of slide previews with
 * the PDF's sections as headings.
 *
 * @fires loaded - The slides are known and shown; headings may still follow. Detail: {@link ReadyDetail}.
 * @fires ready - The whole structure of the PDF is available. Detail: {@link ReadyDetail}.
 * @fires outlinechange - The headings come from another outline. Detail: {@link OutlineDetail}.
 * @fires outlinecheck - The titles of a given outline were looked for on their pages. Detail: {@link OutlineCheckDetail}.
 * @fires largeview - The large view of a slide opened or closed. Detail: {@link LargeViewDetail}.
 * @fires pagechange - Another page is shown enlarged or presented, or none any more.
 *   Detail: {@link PageChangeDetail}.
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
    sources: { attribute: false },
    deckTitle: { type: String, attribute: 'deck-title' },
    leafBookmarks: { type: String, attribute: 'leaf-bookmarks' },
    structure: { type: String },
    outline: { attribute: false }, pageTags: { attribute: false },
    missingFeatures: { type: String, attribute: 'missing-features' },
    overlays: { type: String },
    zoom: { type: Number },
    deepLinks: { type: Boolean, attribute: 'deep-links' },
    linkFragment: { type: String, attribute: 'link-fragment' },
    cacheKey: { attribute: 'cache-key' },
    fileName: { attribute: 'file-name' },
    workerSrc: { type: String, attribute: 'worker-src' },
    noDownload: { type: Boolean, attribute: 'no-download' },
    noSettings: { type: Boolean, attribute: 'no-settings' },
    hostSections: { type: Boolean, attribute: 'host-sections' },
    hostSaves: { attribute: 'host-saves' },
    emptySections: { type: String, attribute: 'empty-sections' },
    unmatched: { type: String },
    tocNumbers: { type: String, attribute: 'toc-numbers' },
    plainPreviews: { type: Boolean, attribute: 'plain-previews' },
    noReadTitles: { type: Boolean, attribute: 'no-read-titles' },
    relatedOnly: { type: Boolean, attribute: 'related-only' },
    minimap: { type: String },
    appearance: { type: String },
    talkLine: { type: String, attribute: 'talk-line' },
    buttonWords: { type: String, attribute: 'button-words' },
    _extRevision: { state: true },
  };

  /** URL of the PDF. */
  declare src: string | null;
  /**
   * Several PDFs shown as one overview, each a chapter; it wins over `src`. A list of one is
   * that PDF alone. A list with the same addresses and keys as before loads nothing anew.
   */
  declare sources: SourceInput[] | null;
  /** The title of several PDFs shown as one, where a PDF's title is shown. */
  declare deckTitle: string | null;
  /** How bookmarks without children are shown: `auto`, `title` or `heading`. */
  declare leafBookmarks: LeafBookmarks;
  /** How pages and bookmarks are read: `auto`, `labels`, `pages`, or a reader of the host's. */
  declare structure: NonNullable<ModelSettings['structure']>;
  /** An outline that takes the place of the PDF's bookmarks (see `outlineOf`); null for the PDF's own. */
  declare outline: RawOutlineItem[] | null;
  /** Tags for pages of the PDF, added to those it brings (see `PageTag`); null for none. */
  declare pageTags: NonNullable<SourceInput['pageTags']> | null;
  /**
   * What the PDF cannot give is shown as not available (`show`, the default) with a way to
   * supply it, or left out (`hide`).
   */
  declare missingFeatures: 'show' | 'hide';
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
  /** Hide the gear and the panel of the settings; `appearance`, `talk-line` and `minimap` then stay as given. */
  declare noSettings: boolean;
  /** The host page offers the way to change sections (see `sectionsOffer`): the quiet "Sections" button is not shown. */
  declare hostSections: boolean;
  /** The host page keeps sections that were added, and this sentence says how: the dialog offers no "Save as file" of its own. */
  declare hostSaves: string | null;
  /**
   * What a search does with sections that hold no match: `hide` (default) removes them,
   * `keep` leaves their headings and puts a placeholder where their slides were.
   */
  declare emptySections: 'hide' | 'keep';
  /** What a search does with the pages that do not match: `hide` (default), or `grey`: they stay in the overview, greyed. */
  declare unmatched: 'hide' | 'grey';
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
   * Show no titles read from the slides. By default a slide without a title from a bookmark
   * or a sections list is named by the heading line on it.
   */
  declare noReadTitles: boolean;
  /**
   * While slides are selected, show only them and the slides related to them by links
   * (those they link to and those that link to them); everything else is hidden.
   */
  declare relatedOnly: boolean;
  /** `on` or `off` shows or hides the map at the right edge. Default: as last time, else on. */
  declare minimap: 'on' | 'off' | null;
  /** `off`: a presentation does not say, with its leave button, which page of how many is shown. Default: on. */
  declare talkLine: 'on' | 'off' | null;
  /** `on`: the toolbar's buttons show their words where all fit on one row, and the element has `data-words`, for the page's own. Default: as the reader chose, else `off`. */
  declare buttonWords: 'on' | 'off' | null;
  /** The colours the viewer starts with: `light` or `dark`, or `device` for those of the system. Default: as the reader chose in the settings, else `device`. */
  declare appearance: 'device' | 'light' | 'dark' | null;

  /** Counts up when what the extensions contribute changed. */
  declare _extRevision: number;

  readonly #source: ContextSource = {
    element: this,
    deck: () => this.#document.deck,
    shown: () => this.#search.order(),
    selection: () => this.#selection.state.selected,
    top: () => this.#scrolling.topFrame(),
    select: (frames) => this.#selection.set(frames, null),
    reveal: (frame, options) => this.#navigate.reveal(frame, options),
    open: (frame, step) => { this.#opening.open(frame, step); },
    lightbox: () => this.#opening.state.position, current: () => this.#opening.current,
    refresh: (keepPlace, show) => this.#refresh(keepPlace, show),
    icon: iconMarkup,
    say: (note) => this.#panels.say(note),
    panel: (extension, name) => this.#surfaces.panel(extension, name), openPanel: (extension) => this.#surfaces.openPanel(extension),
    contents: (open) => this.#panels.openContents(open),
    restructure: (source, change) => this.#document.restructure(source, change),
    openDeck: (url, cacheKey) => this.#document.openDeck(url, cacheKey),
  };
  readonly #extensions = new ExtensionHost((extension, kept) => createContext(this.#source, extension, kept));
  readonly #surfaces = new Surfaces(this, this.#extensions);
  /** What the controllers see of the element and of each other. */
  readonly #parts = ((element: SectileViewer): ViewerParts => ({
    host: element,
    get address() { return element.#address; },
    get tags() { return element.#tags; },
    get panels() { return element.#panels; },
    get zoom() { return element.#zoom; },
    get previews() { return element.#previews; },
    get selection() { return element.#selection; },
    get opening() { return element.#opening; },
    extensions: {
      closePanel: (focus) => element.#surfaces.closePanel(focus),
      tapSelects: () => element.#extensions.tapSelects(), allTags: () => element.#extensions.allTags(), tags: () => element.#extensions.tags(), tagWays: () => element.#extensions.tagWays(), keys: () => element.#extensions.keys(), tools: () => element.#extensions.tools(),
      key: (event, where) => element.#extensions.key(event, where), answered: (said, back) => element.#extensions.answered(said, back), byHand: () => element.#extensions.byHand(),
      lift: (frame) => element.#extensions.lift(frame),
      filters: () => element.#extensions.filters(),
      document: (deck, was) => element.#extensions.document(deck, was),
      mapColouring: (model) => element.#extensions.mapColouring(model),
      moved: (by) => element.#extensions.moved(by),
      decorate: (target) => element.#extensions.decorate(target),
      missing: (deck) => element.#extensions.missing(deck),
    },
    get document() { return element.#document; },
    get text() { return element.#text; },
    get reload() { return element.#reload; },
    get view() { return element.#view; },
    get scroll() { return element.#scrolling; },
    get map() { return element.#map; }, get settings() { return element.#settings; },
    get surfaces() { return element.#surfaces; },
    get trays() { return element.#trays; },
    get toolbar() { return element.#toolbar; },
    get folds() { return element.#folds; },
    get missing() { return element.#missing; },
    get navigate() { return element.#navigate; },
    touch: (key, was) => {
      if (!element.#dirty.has(key)) element.#dirty.set(key, was);
      element.requestUpdate();
    },
    get search() { return element.#search; },
  }))(this);
  readonly #address = new Address(this.#parts);
  readonly #tags = new Tags(this.#parts);
  readonly #panels = new Panels(this.#parts);
  readonly #zoom = new Zoom(this.#parts);
  readonly #selection = new SlideSelection(this.#parts);
  readonly #opening = new Opening(this.#parts);
  readonly #previews = new Previews(this.#parts);
  readonly #folds = new Folds(this.#parts);
  readonly #search = new Search(this.#parts);
  readonly #view = new GridView(this.#parts);
  readonly #scrolling = new Scrolling(this.#parts);
  readonly #map = new DeckMap(this.#parts); readonly #settings = new Settings(this.#parts);
  readonly #navigate = new Navigate(this.#parts);
  readonly #trays = new Trays(this.#parts);
  readonly #grid = new Grid(this.#parts);
  readonly #missing = new Missing(this.#parts);
  readonly #toolbar = new Toolbar(this.#parts);
  readonly #text = new SlideText(this.#parts);
  readonly #reload = new Reload(this.#parts);
  // Last: what it clears on disconnecting is the others'.
  readonly #document = new PdfDocument(this.#parts);
  /** Values of controllers that changed since the last update, each with what it was before. */
  readonly #dirty = new Map<string, unknown>();

  constructor() {
    super();
    this.src = this.sources = this.deckTitle = null;
    this.leafBookmarks = 'auto';
    this.structure = 'auto';
    this.outline = this.pageTags = null;
    this.missingFeatures = 'show';
    this.overlays = 'collapse';
    this.zoom = null;
    this.deepLinks = false;
    this.linkFragment = 'own';
    this.cacheKey = null;
    this.workerSrc = null;
    this.fileName = null;
    this.noDownload = this.noSettings = false;
    this.hostSections = false; this.hostSaves = null;
    this.emptySections = this.unmatched = 'hide';
    this.tocNumbers = 'slides';
    this.plainPreviews = false; this.noReadTitles = false;
    this.relatedOnly = false;
    this.minimap = this.talkLine = this.appearance = this.buttonWords = null;
    this._extRevision = 0;
  }

  // ---------------------------------------------------------------- public API
  /** The document model, once `ready` has fired. */
  get model(): DocumentModel | null {
    return this.#document.model;
  }

  /** The page shown enlarged or presented, as `pagechange` tells it; null while none is. */
  get current(): ShownPage | null {
    return this.#opening.current;
  }

  /** Share of the outline that is read. Tests set it to see what a slow line leaves. */
  set _structure(share: number) {
    this.#document.state.structure = share;
  }

  /**
   * The place in the grid: the slide at the top (by page label), how far it is scrolled past
   * (`fraction` of its row) and how far below the top its row begins otherwise (`offset`, in
   * pixels). Null before the grid is laid out. Setting it scrolls there; before the PDF is
   * read, as soon as its slides are known.
   */
  get place(): Place | null {
    return this.#scrolling.place;
  }

  set place(value: Place | null) {
    this.#scrolling.place = value;
  }

  /** Scrolls to the slide with this page label and marks it. Returns false when there is none. */
  goTo(pageLabel: string): boolean {
    const frame = this.#document.model ? findFrame(this.#document.model, pageLabel) : null;
    if (!frame) return false;
    this.#navigate.reveal(frame.index, { mark: true });
    return true;
  }

  /**
   * How many pages had their text read from the PDF and how many took it from the store, and
   * how many small pictures for the comparison were rendered and taken from the store; the
   * PDF shown and the one compared with together. For diagnostics and tests.
   */
  get readings(): { read: number; kept: number; pictures: number; keptPictures: number } {
    return this.#document.readings;
  }

  /**
   * How many previews are held ready and how many pixels they take, how many were rendered
   * and how many taken from the store; for diagnostics and tests.
   */
  get previews(): {
    held: number; pixels: number; rendered: number; kept: number;
    carried: number; confirmed: number; replaced: number; waiting: number;
  } {
    return this.#previews.counts;
  }

  /** What is known of the PDF for what it can give; for tests. */
  get structureFacts(): PdfFacts | null {
    return this.#missing.facts;
  }

  /** Sets the zoom: a tile width in CSS pixels, or a number of columns that fill the row. */
  setZoom(zoom: number | { columns: number }): void {
    this.#zoom.set(zoom);
  }

  /** Moves keyboard focus into the grid, so that the zoom and search keys work. */
  focus(options?: FocusOptions): void {
    const scroller = this.#view.scroller;
    if (scroller) scroller.focus(options);
    else super.focus(options);
  }

  /** The selected slides as text with ranges of page labels, e.g. `0:02-0:05, 1:03`. */
  get selection(): string {
    return this.#selection.text;
  }

  /** Selects the slides named by a range text; an empty text clears the selection. */
  set selection(text: string) {
    this.#selection.select(text);
  }

  /**
   * The slides a slide links to and the slides that link to it, as page labels. Complete
   * once the PDF has been read through (when the search stops showing "reading").
   */
  linksOf(pageLabel: string): { to: string[]; from: string[] } {
    return this.#selection.linksOf(pageLabel);
  }

  /** Opens the lightbox on a slide, without firing `select`. */
  open(pageLabel: string, step?: number): boolean {
    const frame = this.#document.model ? findFrame(this.#document.model, pageLabel) : null;
    return frame ? this.#opening.open(frame.index, step) : false;
  }

  /** Closes the lightbox. */
  close(): void {
    this.#opening.close();
  }

  /** Sets the search query, as if typed into the search box. */
  search(query: string): void {
    this.#search.query = query;
    this.#search.run();
  }

  /**
   * Loads the PDF again and swaps the new version in, keeping zoom, place, selection,
   * search and folded sections. The grid stays as it is until the new version is ready.
   * `url` names where to load from, for a host whose server would answer the same address
   * from a cache; `src` stays what it is. Resolves to false when the new version could not
   * be read; the old one then stays.
   */
  reload(url?: string): Promise<boolean> {
    return this.#document.reload(url);
  }

  /** At rest, for a page that hides the element for a while: it makes and reads nothing and keeps its layout; false after it is shown again. */
  get paused(): boolean { return this.#view.rest.on; }
  set paused(on: boolean) { this.#view.rest.set(Boolean(on)); }

  /**
   * Whether the bar under the toolbar (changes, and the sections of extensions) is open. It is drawn when it is open
   * and has something to hold. Writing it opens or closes the bar as its toolbar button does,
   * but is not kept as the reader's choice; it can be written before the PDF is read.
   */
  get barOpen(): boolean { return this.#toolbar.state.changes; }
  set barOpen(open: boolean) { this.#toolbar.setOpen(Boolean(open)); }

  /** What the dialog for sections offers now: to add them, to paste a waited-for answer, to change them; null when nothing. */
  get sectionsOffer(): 'add' | 'answer' | 'change' | null { return this.#missing.offer; }

  /** Opens the dialog for sections, with `change` at the steps for a new answer; false where it has nothing to offer. */
  openSections(change = false): boolean { return this.#missing.open(change); }

  /** Shows a short note at the bottom of the viewer for a few seconds. */
  notify(note: string): void {
    this.#panels.say(note);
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

  protected firstUpdated(): void {
    this.#view.observe();
    this.#zoom.listen(this.#view.scroller!);
    this.#view.measure();
  }

  protected willUpdate(changed: PropertyValues): void {
    // What changed since the last update: the element's properties and the values of its controllers.
    const has = (key: string): boolean => changed.has(key) || this.#dirty.has(key);
    this.#document.update(changed);
    this.#scrolling.catchUp();

    this.#settings.fromHost(changed);
    this.#zoom.update(changed, this.#dirty);

    this.#selection.keys.hold();

    // Relations first: with "related only" they decide which slides the layout holds.
    let refiltered = false;
    if (has('selected') || has('links') || has('model') || has('relatedOnly')) {
      this.#selection.relate();
      refiltered = this.#search.filter();
    }
    if (['_extRevision', 'model'].some(has)) refiltered = this.#search.filter() || refiltered;
    const relaid = this.#view.update(has, refiltered);
    this.#map.update(has, relaid);
    this.#scrolling.apply();
    this.#dirty.clear();
  }

  protected updated(): void {
    adoptSheets(this.renderRoot as ShadowRoot, this.#extensions.styleSheets());
    this.#surfaces.draw();
    this.#toolbar.checkWrap();
    this.#scrolling.write(this.#view.scroller);
    this.#previews.request();
    this.#previews.wantCovers();
    this.#previews.paint();
    this.#opening.announce(); this.#selection.keys.apply();
    const frame = this.#scrolling.takeFocus();
    if (frame !== null) {
      // Closing the dialog restores focus to where it was before; move it afterwards.
      const lightbox = this.renderRoot.querySelector('sectile-lightbox');
      void (lightbox?.updateComplete ?? Promise.resolve()).then(() => {
        this.renderRoot.querySelector<HTMLElement>(`.tile[data-frame="${frame}"] .thumb`)?.focus({ preventScroll: true, focusVisible: this.#selection.keys.byKey || undefined });
      });
    }
  }

  /** An extension's data changed. */
  #refresh(keepPlace: boolean, show: number | undefined): void {
    if (show !== undefined) {
      this.#scrolling.toTop();
      this.#scrolling.show({ kind: 'frame', id: show, align: 'reveal' });
    } else if (keepPlace) {
      this.#scrolling.holdTop();
    }
    this._extRevision++;
  }

  #onKeyDown(event: KeyboardEvent): void {
    // The reader moves on: a place that was set holds no longer.
    this.#scrolling.readerMoved();
    const typing = isTextField(event.composedPath()[0]);
    if (event.key === 'Escape' && this.#panels.close()) {
      event.preventDefault();
      return;
    }
    if (typing) {
      this.#search.typed(event);
      return;
    }
    if (this.#opening.state.position) return;
    if (this.#extensions.key(event, 'grid')) {
      event.preventDefault();
      return;
    }
    if (this.#selection.key(event)) {
      event.preventDefault();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (!this.#search.key(event) && !this.#panels.key(event) && !this.#selection.escape(event) && !this.#zoom.key(event)) return;
    event.preventDefault();
  }

  protected render() {
    const model = this.#document.model;
    const crumbs = this.#view.crumbs();
    const current = crumbs[crumbs.length - 1] ?? null;

    return html`
      <div class="root ${this.#view.state.narrow ? 'narrow' : ''}" @keydown=${this.#onKeyDown} @pointerdown=${this.#panels.beside} @click=${this.#panels.spent}>
        ${this.#toolbar.render()}

        ${this.#toolbar.changesBar()}

        <div class="body">
          ${renderPopovers(this.#parts, model)}
          ${this.#panels.state.contents && model
            ? guard([model, current, this.#view.shown, this.tocNumbers, this.sectionsOffer, this._extRevision], () => this.#panels.contents(model, current))
            : nothing}
          ${this.#grid.render()}
          ${this.#map.render()}
        </div>

        ${this.#panels.note()}

        ${this.#lightbox(model)}
      </div>
    `;
  }

  #lightbox(model: DocumentModel | null): TemplateResult {
    return html`
        <sectile-lightbox
          .model=${model}
          .read=${this.#text.titles}
          .doc=${this.#document.pages}
          .thumbs=${this.#previews.source}
          .order=${this.#opening.state.position ? this.#search.order() : []} .greyed=${this.unmatched === 'grey'} .resume=${this.#opening.state.resume} .talkLine=${this.#settings.state.talkLine}
          .position=${this.#opening.state.position}
          .copyLinks=${this.deepLinks}
          .note=${this.#panels.state.note}
          .pictureOf=${this.#document.pictureOf}
          .revision=${this._extRevision} .parts=${this.#extensions.lightboxParts()} .extensionStyles=${this.#extensions.styleSheets()} @ext-key=${this.#opening.onExtensionKey}
          @navigate=${this.#opening.onNavigate}
          @presenting=${() => this.#opening.onPresenting()}
          @close=${this.#opening.close}
          @copy-link=${(event: CustomEvent<number>) => this.#address.copyLink(event.detail)}
        ></sectile-lightbox>`;
  }

  static styles = [theme, ...viewerStyles];
}

customElements.define('sectile-viewer', SectileViewer);

declare global {
  interface HTMLElementTagNameMap {
    'sectile-viewer': SectileViewer;
  }
}
