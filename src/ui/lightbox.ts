import { LitElement, html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { TextLayer, type PDFDocumentProxy } from 'pdfjs-dist';
import { findFrame, headingPath, type DocumentModel, type Frame } from '../core/model.js';
import type { Blank, PresentAction } from '../core/present.js';
import { isField, moveAction } from './lightboxkeys.js';
import { resolveDestination, type PdfDocumentLike } from '../pdf/load.js';
import type { ThumbnailSource } from '../pdf/thumbs.js';
import { icons } from './icons.js';
import type { Deck, LightboxPart } from './extension.js';
import { adoptSheets } from './host.js';
import type { LightboxPosition, LinkBox } from './lightbox.types.js';
import { fillParts, offerKey, otherPicture, partElements, slideClasses } from './lightboxparts.js';

export type { LightboxPosition };

import { lightboxStyles } from './lightbox.styles.js';
import { theme } from './theme.js';

/** How long a sharp slide may stay while the next one is made, before a rough preview takes over. */
const HOLD_MS = 140;

/** How long the exit button and the mouse pointer stay after the last movement in the presentation. */
const AWAKE_MS = 2000;
/** How long a label that is being typed, or a message, stays on the screen. */
const TYPED_MS = 5000;

/**
 * Shows one slide large in a modal dialog. Steps through overlay steps and frames and
 * makes the links on the slide work. The presentation shows its stage on the full screen.
 */
export class SectileLightbox extends LitElement {
  static properties = {
    model: { attribute: false },
    doc: { attribute: false },
    thumbs: { attribute: false },
    order: { attribute: false },
    position: { attribute: false },
    copyLinks: { type: Boolean },
    note: { type: String },
    pictureOf: { attribute: false },
    revision: { attribute: false },
    parts: { attribute: false },
    extensionStyles: { attribute: false },
    _links: { state: true },
    _size: { state: true },
    _aspect: { state: true },
    _presenting: { state: true },
    _awake: { state: true },
    _blank: { state: true },
    _typed: { state: true },
    _message: { state: true },
  };

  declare model: DocumentModel | null;
  declare doc: PDFDocumentProxy | null;
  declare thumbs: ThumbnailSource | null;
  /** Frame indices that stepping moves through, in order (the frames shown in the grid). */
  declare order: readonly number[];
  declare position: LightboxPosition | null;
  declare copyLinks: boolean;
  /** A short message to show over the slide, such as "Link copied". */
  declare note: string;
  /** Renders the slides of another deck large, for a picture of an extension. */
  declare pictureOf: ((deck: Deck) => ThumbnailSource | null) | null;
  /** Counts up when what the extensions draw changed. */
  declare revision: number;
  /** What extensions add, and the sheets of their styles. */
  declare parts: readonly LightboxPart[];
  declare extensionStyles: readonly CSSStyleSheet[];
  declare _links: LinkBox[];
  declare _size: { width: number; height: number };
  /** Height by width of the page shown; pages of one PDF may differ. */
  declare _aspect: number | null;
  /** True while the stage is on the full screen; follows the browser, see #onFullscreenChange. */
  declare _presenting: boolean;
  /** Whether the exit button and the mouse pointer show in the presentation. */
  declare _awake: boolean;
  declare _blank: Blank | null;
  /** The page label typed so far in the presentation. */
  declare _typed: string;
  /** A message of the lightbox itself, such as that a label typed does not exist. */
  declare _message: string;

  #renderedKey = '';
  /**
   * True after a new version of the PDF came in while a slide is shown: the picture on the
   * screen stays until the new version's sharp one is drawn.
   */
  #keepShown = false;
  #resize: ResizeObserver | null = null;
  #swipe: { id: number; x: number; y: number } | null = null;
  #pointers = 0;
  #sharpTimer = 0;
  /** Sharp pictures of the slide shown and its neighbours, newest last; key as #renderedKey. */
  #sharp = new Map<string, HTMLCanvasElement>();
  #pending = new Map<string, { done: Promise<HTMLCanvasElement | null>; cancel(): void }>();
  /** True while the canvas holds a sharp picture, of this slide or of the one before. */
  #holdsSharp = false;
  /** Until when the slide before may stay while the sharp picture of this one is made. */
  #holdUntil = 0;
  #holdTimer = 0;
  #direction: 1 | -1 = 1;
  /** The selectable text over the slide: which page of which PDF it is for, and its page width in points. */
  #text: { doc: PDFDocumentProxy; page: number; layer: TextLayer | null; width: number } | null = null;
  /** True when the last press began on the slide: its click is not one beside the slide. */
  #pressOnSlide = false;

  constructor() {
    super();
    this.model = null;
    this.doc = null;
    this.thumbs = null;
    this.order = [];
    this.position = null;
    this.copyLinks = false;
    this.note = '';
    this.pictureOf = null;
    this.revision = 0;
    this.parts = [];
    this.extensionStyles = [];
    // On whenever the page is opened: turning it off is for a look at the plain slide, not a
    // setting. An "off" that outlived the visit would hide the feature.
    this._links = [];
    this._size = { width: 0, height: 0 };
    this._aspect = null;
    this._presenting = false;
    this._awake = false;
    this._blank = null;
    this._typed = '';
    this._message = '';
  }

  /** True while the slide is shown alone on the full screen. */
  get presenting(): boolean {
    return this._presenting;
  }

  get #stage(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>('.stage');
  }

  get #dialog(): HTMLDialogElement | null {
    return this.renderRoot.querySelector('dialog');
  }

  get #frame(): Frame | null {
    return this.position && this.model ? (this.model.frames[this.position.frame] ?? null) : null;
  }

  connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated) this.#observe();
  }

  protected firstUpdated(): void {
    this.#observe();
  }

  #observe(): void {
    const stage = this.renderRoot.querySelector('.stage');
    if (!stage || this.#resize) return;
    this.#resize = new ResizeObserver(() => this.#fit());
    this.#resize.observe(stage);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('keydown', this.#onWindowKey, true);
    this.#resize?.disconnect();
    this.#resize = null;
    // The browser ends fullscreen with the removal, but tells the document, not the stage.
    this.#setPresenting(false);
    this.#forget();
    // A dialog removed while open keeps its "open" attribute and would come back non-modal.
    const dialog = this.#dialog;
    if (dialog?.open) dialog.close();
  }

  /** Drops what belongs to the slide shown, so nothing of it appears for the next one. */
  #forget(): void {
    clearTimeout(this.#sharpTimer);
    clearTimeout(this.#holdTimer);
    this.#dropSharp();
    this.#holdsSharp = false;
    this.#holdUntil = 0;
    this.#renderedKey = '';
    this.#swipe = null;
    this.#dropText();
    if (this._links.length) this._links = [];
    if (this._aspect !== null) this._aspect = null;
  }

  /** The slide an extension shows in place of this one, or holds ready; not in the presentation. */
  #picture: { thumbs: ThumbnailSource; page: number; name: string; held: boolean } | null = null;
  /** A number for each other deck, so that its pictures are told apart. */
  readonly #decks = new WeakMap<Deck, number>();
  #deckCount = 0;

  #askPicture(): void {
    this.#picture = null;
    const picture = this._presenting ? null : otherPicture(this.parts, this.position);
    const thumbs = picture && this.pictureOf?.(picture.deck);
    const page = picture?.deck.model.frames[picture.frame]?.pages[picture.step];
    if (!picture || !thumbs || page === undefined) return;
    let id = this.#decks.get(picture.deck);
    if (id === undefined) this.#decks.set(picture.deck, id = ++this.#deckCount);
    this.#picture = { thumbs, page, name: `deck${id}:${page}`, held: picture.held === true };
  }

  /** The other slide on the screen, if one is. */
  get #shownPicture(): { thumbs: ThumbnailSource; page: number; name: string } | null {
    return this.#picture && !this.#picture.held ? this.#picture : null;
  }

  protected willUpdate(changed: PropertyValues): void {
    if (!this.position && changed.get('position')) for (const part of this.parts) part.closed?.();
    this.#askPicture();
  }

  protected updated(changed: PropertyValues): void {
    const dialog = this.#dialog;
    if (!dialog) return;
    if (this.position && !dialog.open) {
      dialog.showModal();
      // Not on a button of the header, which Space and Enter would press instead of stepping.
      dialog.focus({ preventScroll: true });
      this.#fit();
      // Keys are taken from the whole window while the lightbox is open. Not every browser
      // moves focus into a dialog when it opens, and the reader may click outside it.
      window.addEventListener('keydown', this.#onWindowKey, true);
    } else if (!this.position && dialog.open) {
      dialog.close();
    }
    if (!this.position) {
      this.#type('');
      window.removeEventListener('keydown', this.#onWindowKey, true);
      if (this._presenting) this.#leave();
    }
    if (changed.has('_presenting')) {
      // The button that started it is off the screen; afterwards it has the focus again.
      if (this._presenting) this.#stage?.focus({ preventScroll: true });
      else if (changed.get('_presenting') === true && this.position) {
        this.renderRoot.querySelector<HTMLElement>('.present')?.focus({ preventScroll: true });
      }
    }
    // A rebuild: the slide shown keeps its picture until the new version's is drawn.
    if (this.position && ((changed.has('doc') && changed.get('doc')) || (changed.has('thumbs') && changed.get('thumbs')))) {
      this.#keepShown = true;
    }
    if (changed.has('doc') || (changed.has('position') && !this.position)) this.#forget();
    if (changed.has('thumbs')) this.#dropSharp();
    if (changed.has('position')) {
      const old = changed.get('position') as LightboxPosition | null | undefined;
      const now = this.position;
      if (old && now) this.#direction = now.frame < old.frame || (now.frame === old.frame && now.step < old.step) ? -1 : 1;
    }
    if (changed.has('_aspect')) this.#fit();
    if (['position', '_size', '_presenting', 'thumbs', 'revision'].some((key) => changed.has(key))) this.#show();
    this.#syncText();
    adoptSheets(this.renderRoot as ShadowRoot, this.extensionStyles);
    fillParts(this.renderRoot, this.parts, this.position, this._size);
  }

  // ---------------------------------------------------------------- selectable text

  /**
   * Lays the text of the page shown over the slide, invisible but selectable, so that it can
   * be copied. Only the current version has it, and not while presenting: there a click steps.
   */
  #syncText(): void {
    const box = this.renderRoot.querySelector<HTMLElement>('.text');
    const frame = this.#frame;
    const doc = this.doc;
    const page = frame && this.position && doc && !this.#shownPicture && !this._presenting
      ? frame.pages[this.position.step] : undefined;
    if (!box || page === undefined || !doc) {
      this.#dropText();
      return;
    }
    const text = this.#text;
    if (text && text.doc === doc && text.page === page) {
      this.#scaleText(box);
      return;
    }
    this.#dropText();
    const mine = { doc, page, layer: null as TextLayer | null, width: 0 };
    this.#text = mine;
    void (async () => {
      try {
        const proxy = await doc.getPage(page + 1);
        const content = await proxy.getTextContent();
        if (this.#text !== mine) return;
        const viewport = proxy.getViewport({ scale: 1 });
        mine.width = viewport.width;
        const layer = new TextLayer({ textContentSource: content, container: box, viewport });
        mine.layer = layer;
        // Sized by the slide around it, scaled by a variable: a resize needs no new layer.
        box.style.width = '';
        box.style.height = '';
        this.#scaleText(box);
        await layer.render();
        if (this.#text !== mine) return;
        // Closes the text: while selecting, it covers the gaps between the runs, so that the
        // selection follows the pointer instead of running to the end of the slide.
        const end = document.createElement('div');
        end.className = 'endOfContent';
        box.append(end);
      } catch {
        // A slide whose text cannot be read is still a slide.
      }
    })();
  }

  #scaleText(box: HTMLElement): void {
    const width = this.#text?.width ?? 0;
    if (width > 0 && this._size.width > 0) box.style.setProperty('--total-scale-factor', String(this._size.width / width));
  }

  /** Removes the selectable text and a selection in it. */
  #dropText(): void {
    const text = this.#text;
    if (!text) return;
    this.#text = null;
    text.layer?.cancel();
    const box = this.renderRoot.querySelector<HTMLElement>('.text');
    if (box) {
      if (this.#selectionIn(box)) window.getSelection()?.removeAllRanges();
      box.replaceChildren();
      box.classList.remove('selecting');
    }
  }

  /** The shadow roots from the document down to the lightbox's own. */
  get #shadowRoots(): ShadowRoot[] {
    const roots: ShadowRoot[] = [];
    let root: Node = this.renderRoot;
    while (root instanceof ShadowRoot) {
      roots.push(root);
      root = root.host.getRootNode();
    }
    return roots;
  }

  /**
   * The selection's range as nodes inside the lightbox. Some browsers report a selection
   * inside a shadow root on a host outside it; `getComposedRanges` tells where it really is.
   */
  #selectionRange(): AbstractRange | null {
    const selection = window.getSelection() as (Selection & {
      getComposedRanges?(options: { shadowRoots: ShadowRoot[] }): StaticRange[];
    }) | null;
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null;
    if (selection.getComposedRanges) {
      try {
        return selection.getComposedRanges({ shadowRoots: this.#shadowRoots })[0] ?? null;
      } catch {
        // An older form of the method: the range as the selection reports it.
      }
    }
    return selection.getRangeAt(0);
  }

  /** True when the selection of the page lies (partly) in the element. */
  #selectionIn(element: HTMLElement): boolean {
    const range = this.#selectionRange();
    return range !== null && (element.contains(range.startContainer) || element.contains(range.endContainer));
  }

  /** Selects the whole text of the slide shown. */
  #selectAllText(): boolean {
    const box = this.renderRoot.querySelector<HTMLElement>('.text');
    if (!box || !this.#text || !box.firstChild) return false;
    const selection = window.getSelection();
    if (!selection) return false;
    const range = document.createRange();
    range.selectNodeContents(box);
    selection.removeAllRanges();
    selection.addRange(range);
    return true;
  }

  #onTextDown(event: PointerEvent): void {
    if (event.button !== 0) return;
    const box = event.currentTarget as HTMLElement;
    // Where the selection begins, for a drag that leaves the slide (see #extendSelection).
    const anchor = this.#caretAt(event.clientX, event.clientY);
    box.classList.add('selecting');
    // A drag beyond the slide would otherwise select the page behind the dialog: only the
    // text of the slide stays selectable until the button is released.
    const root = document.documentElement.style;
    const before = root.getPropertyValue('user-select');
    root.setProperty('user-select', 'none');
    this.#dialog?.classList.add('selecting');
    let frame = 0;
    const move = (moved: PointerEvent): void => {
      const { clientX: x, clientY: y } = moved;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => this.#extendSelection(box, anchor, x, y));
    };
    const end = (ended: PointerEvent): void => {
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', end, true);
      window.removeEventListener('pointercancel', end, true);
      cancelAnimationFrame(frame);
      const { clientX: x, clientY: y } = ended;
      requestAnimationFrame(() => {
        if (ended.type === 'pointerup') this.#extendSelection(box, anchor, x, y);
        box.classList.remove('selecting');
        this.#dialog?.classList.remove('selecting');
        if (before) root.setProperty('user-select', before);
        else root.removeProperty('user-select');
      });
    };
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', end, true);
    window.addEventListener('pointercancel', end, true);
  }

  /** The place in the text under a point of the screen. */
  #caretAt(x: number, y: number): { node: Node; offset: number } | null {
    const doc = document as Document & {
      caretPositionFromPoint?(x: number, y: number, options?: { shadowRoots?: ShadowRoot[] }): { offsetNode: Node; offset: number } | null;
    };
    if (doc.caretPositionFromPoint) {
      const caret = doc.caretPositionFromPoint(x, y, { shadowRoots: this.#shadowRoots });
      return caret ? { node: caret.offsetNode, offset: caret.offset } : null;
    }
    const range = document.caretRangeFromPoint?.(x, y);
    return range ? { node: range.startContainer, offset: range.startOffset } : null;
  }

  /**
   * Beside the slide the browser finds no text and lets the selection jump. After its own
   * update, the end of the selection goes to the text nearest to the point instead: on the
   * line at that height, its end or start; above or below the slide, the first or last line.
   */
  #extendSelection(box: HTMLElement, anchor: { node: Node; offset: number } | null, x: number, y: number): void {
    const rect = box.getBoundingClientRect();
    if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return;
    if (!anchor || !box.contains(anchor.node)) return;
    const runs = [...box.querySelectorAll('span')]
      .map((span) => ({ text: span.firstChild, rect: span.getBoundingClientRect() }))
      .filter((run): run is { text: Text; rect: DOMRect } => run.text instanceof Text && run.rect.width > 0);
    if (runs.length === 0) return;
    const atY = Math.min(Math.max(y, rect.top), rect.bottom);
    const gap = (run: { rect: DOMRect }): number => Math.max(run.rect.top - atY, atY - run.rect.bottom, 0);
    const nearest = Math.min(...runs.map(gap));
    const line = runs.filter((run) => gap(run) === nearest);
    let node: Text;
    let offset: number;
    if (x > rect.right || (x >= rect.left && y > rect.bottom)) {
      const run = line.reduce((a, b) => (b.rect.right > a.rect.right ? b : a));
      [node, offset] = [run.text, run.text.length];
    } else if (x < rect.left || y < rect.top) {
      const run = line.reduce((a, b) => (b.rect.left < a.rect.left ? b : a));
      [node, offset] = [run.text, 0];
    } else return;
    try {
      window.getSelection()?.setBaseAndExtent(anchor.node, anchor.offset, node, offset);
    } catch {
      // A browser that cannot place the selection leaves it as it is.
    }
  }

  /** Fits the slide into the stage, keeping the page's proportions. */
  #fit(): void {
    const stage = this.renderRoot.querySelector<HTMLElement>('.stage');
    if (!stage || !this.thumbs) return;
    // The space inside the stage's padding.
    const style = getComputedStyle(stage);
    const availableWidth = stage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const availableHeight = stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    if (availableWidth <= 0 || availableHeight <= 0) return;
    const aspect = this._aspect ?? this.thumbs.aspect;
    const width = Math.floor(Math.min(availableWidth, availableHeight / aspect));
    const height = Math.floor(width * aspect);
    if (width !== this._size.width || height !== this._size.height) this._size = { width, height };
  }

  /** Gives back the sharp pictures held and stops those being made. */
  #dropSharp(): void {
    for (const job of this.#pending.values()) job.cancel();
    this.#pending.clear();
    for (const canvas of this.#sharp.values()) canvas.width = canvas.height = 0;
    this.#sharp.clear();
  }

  /** The sharp picture of a page, made once; null when stopped or failed. */
  #sharpOf(key: string, thumbs: ThumbnailSource, page: number, pixels: number): Promise<HTMLCanvasElement | null> {
    const held = this.#sharp.get(key);
    if (held) {
      this.#sharp.delete(key);
      this.#sharp.set(key, held);
      return Promise.resolve(held);
    }
    const waiting = this.#pending.get(key);
    if (waiting) return waiting.done;
    const canvas = document.createElement('canvas');
    const job = thumbs.renderLarge(page, pixels, canvas);
    const done = job.done.then((ok) => {
      if (this.#pending.get(key)?.done === done) this.#pending.delete(key);
      else return null; // dropped meanwhile
      if (!ok) return null;
      this.#sharp.set(key, canvas);
      // Keep a handful: the slide shown, its neighbours and the last ones seen.
      let pixelsHeld = 0;
      for (const each of this.#sharp.values()) pixelsHeld += each.width * each.height;
      for (const [oldKey, old] of this.#sharp) {
        if (this.#sharp.size <= 6 && pixelsHeld <= 40_000_000) break;
        if (oldKey === key || oldKey === this.#renderedKey) continue;
        pixelsHeld -= old.width * old.height;
        old.width = old.height = 0;
        this.#sharp.delete(oldKey);
      }
      return canvas;
    });
    this.#pending.set(key, { done, cancel: () => job.cancel() });
    return done;
  }

  /** Stops the pictures being made, except the one named. */
  #cancelPending(except: string): void {
    for (const [key, job] of this.#pending) {
      if (key === except) continue;
      job.cancel();
      this.#pending.delete(key);
    }
  }

  #paint(canvas: HTMLCanvasElement, image: CanvasImageSource & { width: number; height: number }): void {
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext('2d')?.drawImage(image, 0, 0);
  }

  #show(): void {
    const frame = this.#frame;
    const canvas = this.renderRoot.querySelector<HTMLCanvasElement>('.slide > canvas');
    if (!frame || !canvas || !this.thumbs || !this.position || this._size.width === 0) return;
    const other = this.#shownPicture;
    const page = other ? other.page : frame.pages[this.position.step];
    const pixels = Math.min(4096, Math.round(this._size.width * (window.devicePixelRatio || 1)));
    const name = other ? other.name : `now:${page}`;
    const key = `${name}@${pixels}`;
    if (key === this.#renderedKey && !this.#keepShown) return;
    const keep = this.#keepShown;
    this.#keepShown = false;
    // After a rebuild the picture shown stays, as when the window is resized.
    const samePage = keep || this.#renderedKey.startsWith(`${name}@`);
    this.#renderedKey = key;
    clearTimeout(this.#sharpTimer);
    clearTimeout(this.#holdTimer);
    this.#cancelPending(key);
    const thumbs = other ? other.thumbs : this.thumbs;

    if (!samePage || keep) {
      if (!keep) this._links = [];
      // Links belong to the slide itself; another in its place is only looked at.
      if (!other) void this.#loadLinks(page);
    }
    const ready = this.#sharp.get(key);
    if (ready) {
      // Made ahead: the slide changes at once, sharp.
      this.#paint(canvas, ready);
      canvas.dataset.sharp = 'true';
      this.#holdsSharp = true;
      this.#holdUntil = 0;
      this.#ahead(key, pixels);
      return;
    }
    canvas.dataset.sharp = 'false';
    if (!samePage) {
      // Not made yet. A sharp slide before stays for a moment rather than giving way to a
      // blurred picture; without one, or when the moment is over, the grid's preview shows.
      const rough = (): void => {
        if (this.#renderedKey !== key) return;
        const preview = other ? null : this.thumbs?.peek(page);
        if (preview && preview.image.width > 0) this.#paint(canvas, preview.image as HTMLCanvasElement);
        else canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
        this.#holdsSharp = false;
        this.#holdUntil = 0;
      };
      const now = performance.now();
      if (this.#holdsSharp && this.#holdUntil === 0) this.#holdUntil = now + HOLD_MS;
      if (!this.#holdsSharp || now >= this.#holdUntil) rough();
      else this.#holdTimer = window.setTimeout(rough, this.#holdUntil - now);
    }
    const start = (): void => {
      void this.#sharpOf(key, thumbs, page, pixels).then((sharp) => {
        if (!sharp || this.#renderedKey !== key) return;
        clearTimeout(this.#holdTimer);
        this.#paint(canvas, sharp);
        canvas.dataset.sharp = 'true';
        this.#holdsSharp = true;
        this.#holdUntil = 0;
        this.#ahead(key, pixels);
      });
    };
    // While the window is resized, wait until the size settles.
    if (samePage && !keep) this.#sharpTimer = window.setTimeout(start, 120);
    else start();
  }

  /**
   * Makes the sharp pictures of the slides one step away, one after the other, the one in
   * the direction of travel first: the next step then shows at once.
   */
  #ahead(key: string, pixels: number): void {
    const frame = this.#frame;
    if (!frame || !this.position || !this.model || !this.thumbs) return;
    const jobs: [string, ThumbnailSource, number][] = [];
    const toward = (direction: 1 | -1): void => {
      const step = this.position!.step + direction;
      let page: number | undefined;
      if (step >= 0 && step < frame.pages.length) page = frame.pages[step];
      else {
        const other = this.#neighbour(frame.index, direction);
        if (other !== null) {
          const pages = this.model!.frames[other].pages;
          page = pages[direction === 1 ? 0 : pages.length - 1];
        }
      }
      if (page !== undefined) jobs.push([`now:${page}@${pixels}`, this.thumbs!, page]);
    };
    toward(this.#direction);
    toward(this.#direction === 1 ? -1 : 1);
    const picture = this.#picture;
    if (picture) {
      const page = frame.pages[this.position.step];
      jobs.push(picture.held
        ? [`${picture.name}@${pixels}`, picture.thumbs, picture.page]
        : [`now:${page}@${pixels}`, this.thumbs, page]);
    }
    const run = async (): Promise<void> => {
      for (const [name, thumbs, page] of jobs) {
        if (this.#renderedKey !== key) return;
        await this.#sharpOf(name, thumbs, page, pixels);
      }
    };
    void run();
  }

  async #loadLinks(page: number): Promise<void> {
    if (!this.doc) return;
    try {
      const proxy = await this.doc.getPage(page + 1);
      const viewport = proxy.getViewport({ scale: 1 });
      const shown = () => {
        const frame = this.#frame;
        return frame !== null && this.position !== null && frame.pages[this.position.step] === page;
      };
      if (shown() && viewport.width > 0) this._aspect = viewport.height / viewport.width;
      const annotations = (await proxy.getAnnotations()) as {
        subtype?: string; rect?: number[]; url?: string; dest?: string | unknown[] | null;
      }[];
      const boxes: LinkBox[] = [];
      for (const annotation of annotations) {
        if (annotation.subtype !== 'Link' || !annotation.rect) continue;
        if (!annotation.url && !annotation.dest) continue;
        const [x1, y1] = viewport.convertToViewportPoint(annotation.rect[0], annotation.rect[1]) as number[];
        const [x2, y2] = viewport.convertToViewportPoint(annotation.rect[2], annotation.rect[3]) as number[];
        boxes.push({
          left: (Math.min(x1, x2) / viewport.width) * 100,
          top: (Math.min(y1, y2) / viewport.height) * 100,
          width: (Math.abs(x2 - x1) / viewport.width) * 100,
          height: (Math.abs(y2 - y1) / viewport.height) * 100,
          url: annotation.url ?? null,
          dest: annotation.dest ?? null,
        });
      }
      if (shown()) this._links = boxes;
    } catch {
      // A slide without readable links is still a slide.
    }
  }

  async #followInternal(event: Event, dest: string | unknown[] | null): Promise<void> {
    event.preventDefault();
    if (!this.doc || !this.model) return;
    const page = await resolveDestination(this.doc as unknown as PdfDocumentLike, dest);
    if (page === null || page < 0 || page >= this.model.numPages) return;
    const frame = this.model.frames[this.model.frameOfPage[page]];
    // A link to a frame lands on its first page (Beamer's frame labels do), but the frame is
    // meant as a whole, as in the handout: show its final slide. A link to a later overlay
    // keeps its page.
    const step = frame.pages.indexOf(page);
    this.#go({ frame: frame.index, step: step <= 0 ? frame.pages.length - 1 : step });
  }

  #go(position: LightboxPosition): void {
    // Going elsewhere drops a label begun.
    if (this._typed !== '') this.#type('');
    this.dispatchEvent(new CustomEvent<LightboxPosition>('navigate', { detail: position }));
  }

  /** The neighbouring frame in the stepping order, or null at the end. */
  #neighbour(frame: number, direction: 1 | -1): number | null {
    const order = this.order;
    if (direction === 1) {
      for (const index of order) if (index > frame) return index;
      return null;
    }
    for (let i = order.length - 1; i >= 0; i--) if (order[i] < frame) return order[i];
    return null;
  }

  /** Moves by one step; past the ends of a frame to the neighbouring frame. */
  step(direction: 1 | -1): void {
    const frame = this.#frame;
    if (!frame || !this.position || !this.model) return;
    const step = this.position.step + direction;
    if (step >= 0 && step < frame.pages.length) {
      this.#go({ frame: frame.index, step });
      return;
    }
    const other = this.#neighbour(frame.index, direction);
    if (other === null) return;
    this.#go({ frame: other, step: direction === 1 ? 0 : this.model.frames[other].pages.length - 1 });
  }

  /** Moves by one frame, to its fully built slide. */
  stepFrame(direction: 1 | -1): void {
    const frame = this.#frame;
    if (!frame || !this.model) return;
    const other = this.#neighbour(frame.index, direction);
    if (other !== null) this.#go({ frame: other, step: this.model.frames[other].pages.length - 1 });
  }

  // ---------------------------------------------------------------- presentation

  #awakeTimer = 0;
  #typedTimer = 0;
  #wakeLock: WakeLockSentinel | null = null;
  /** Where the mouse was seen last, to tell a movement from a layout that changed under it. */
  #mouse: { x: number; y: number } | null = null;
  #pointerType = 'mouse';
  /** When the last presentation ended: an Escape pressed before that has done its work. */
  #endedAt = -Infinity;

  /** Shows the slide alone on the full screen. Needs a key press or click of the reader. */
  #present(): void {
    const stage = this.#stage;
    if (!stage || !this.position || this._presenting || !document.fullscreenEnabled) return;
    // The stage, not the dialog: the standard allows no dialog on the full screen.
    stage.requestFullscreen({ navigationUI: 'hide' }).catch(() => this.#tell('The browser did not allow the full screen.'));
  }

  #leave(): void {
    // Refused only when fullscreen has ended already.
    if (this.#stage?.matches(':fullscreen')) document.exitFullscreen().catch(() => {});
  }

  /** The browser decides when the presentation starts and ends; this follows it. */
  #onFullscreenChange(): void {
    this.#setPresenting(this.#stage?.matches(':fullscreen') ?? false);
    // Closed while the browser was still on its way to the full screen.
    if (this._presenting && !this.position) this.#leave();
  }

  #setPresenting(on: boolean): void {
    if (on === this._presenting) return;
    this._presenting = on;
    this._blank = null;
    this.#type('');
    if (on) {
      this.#mouse = null;
      this.#wake();
      document.addEventListener('visibilitychange', this.#keepScreenOn);
      void this.#keepScreenOn();
    } else {
      this.#endedAt = performance.now();
      clearTimeout(this.#awakeTimer);
      document.removeEventListener('visibilitychange', this.#keepScreenOn);
      void this.#wakeLock?.release().catch(() => {});
      this.#wakeLock = null;
    }
  }

  /** Asks that the screen does not go dark. Browsers drop the lock when the page is hidden. */
  #keepScreenOn = async (): Promise<void> => {
    if (document.visibilityState !== 'visible' || !navigator.wakeLock) return;
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (!this._presenting || (this.#wakeLock && !this.#wakeLock.released)) await lock.release();
      else this.#wakeLock = lock;
    } catch {
      // Refused, as on low battery: the presentation goes on without.
    }
  };

  /** Shows the exit button and the mouse pointer for a moment. */
  #wake(): void {
    this._awake = true;
    clearTimeout(this.#awakeTimer);
    this.#awakeTimer = window.setTimeout(() => { this._awake = false; }, AWAKE_MS);
  }

  #onPointerMove(event: PointerEvent): void {
    if (!this._presenting || event.pointerType !== 'mouse') return;
    const last = this.#mouse;
    this.#mouse = { x: event.screenX, y: event.screenY };
    if (last && (last.x !== event.screenX || last.y !== event.screenY)) this.#wake();
  }

  #type(text: string): void {
    this._typed = text;
    this._message = '';
    this.#fadeNote();
  }

  #tell(message: string): void {
    this._typed = '';
    this._message = message;
    this.#fadeNote();
  }

  #fadeNote(): void {
    clearTimeout(this.#typedTimer);
    if (this._typed === '' && this._message === '') return;
    this.#typedTimer = window.setTimeout(() => this.#type(''), TYPED_MS);
  }

  /** The keys that move, the same in the lightbox and in the presentation. */
  #onMoveKey(event: KeyboardEvent): void {
    if (!this.model) return;
    const action = moveAction(event, this.renderRoot, this._presenting, {
      typed: this._typed, blank: this._blank, labels: this.model.frames.map((frame) => frame.label),
    });
    if (!action) return;
    event.preventDefault();
    // A key held down steps on, but does not switch back and forth.
    if (event.repeat && action.kind !== 'step' && action.kind !== 'slide' && action.kind !== 'type') return;
    if (action.kind === 'leave' && !this._presenting) this.#present();
    else this.#perform(action);
  }

  #perform(action: PresentAction): void {
    if (action.kind === 'type') {
      this.#type(action.text);
      return;
    }
    this.#type('');
    switch (action.kind) {
      case 'step': this.step(action.direction); break;
      case 'slide': this.stepFrame(action.direction); break;
      case 'first': this.#goFirst(); break;
      case 'last': this.#goLast(); break;
      case 'blank': this._blank = action.blank; break;
      case 'resume': this._blank = null; break;
      case 'leave': this.#leave(); break;
      case 'goto': {
        const frame = this.model ? findFrame(this.model, action.label) : null;
        if (frame) this.#go({ frame: frame.index, step: 0 });
        else this.#tell(`Slide ${action.label} was not found.`);
      }
    }
  }

  #onPresentClick(event: MouseEvent): void {
    const control = (event.target as HTMLElement).closest('a, button');
    if (control) {
      // The next Enter is to step, not to follow the same link again.
      if (control.tagName === 'A') this.#stage?.focus({ preventScroll: true });
      return;
    }
    if (this._blank !== null) this.#perform({ kind: 'resume' });
    else if (this.#pointerType === 'mouse') this.#perform({ kind: 'step', direction: 1 });
  }

  // ---------------------------------------------------------------- keys and pointer

  #goFirst(): void {
    if (this.order.length) this.#go({ frame: this.order[0], step: 0 });
  }

  #goLast(): void {
    const last = this.order[this.order.length - 1];
    if (last !== undefined && this.model) this.#go({ frame: last, step: this.model.frames[last].pages.length - 1 });
  }

  #onWindowKey = (event: KeyboardEvent): void => {
    if (!this.position) return;
    if (this._presenting) this.#onMoveKey(event);
    else if (event.key === 'Escape' && (event.repeat || event.timeStamp < this.#endedAt)) event.preventDefault();
    else if (offerKey(this, event)) event.preventDefault();
    else this.#onKey(event);
    // Escape closes also where the browser's own handling of the dialog does not get it.
    if (event.key === 'Escape' && !event.defaultPrevented) {
      event.preventDefault();
      this.#requestClose();
    }
    // Handled here; the page behind must not act on the same key.
    if (event.defaultPrevented) event.stopPropagation();
  };

  #onKey(event: KeyboardEvent): void {
    const target = event.composedPath()[0];
    if ((event.key === 'a' || event.key === 'A') && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey) {
      // The text of the slide, not the page behind the dialog. A field keeps its own.
      if (!isField(target) && this.#selectAllText()) event.preventDefault();
      return;
    }
    // A field keeps its own keys.
    if (!isField(target)) this.#onMoveKey(event);
  }

  #onPointerDown(event: PointerEvent): void {
    this.#pointerType = event.pointerType;
    if (event.pointerType === 'mouse') return;
    this.#pointers++;
    // Two fingers are a pinch, not a swipe.
    this.#swipe = this.#pointers === 1 ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
  }

  #onPointerUp(event: PointerEvent): void {
    if (event.pointerType === 'mouse') return;
    this.#pointers = Math.max(0, this.#pointers - 1);
    const start = this.#swipe;
    this.#swipe = null;
    if (event.type === 'pointercancel') return;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    const swiped = Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5;
    if (!this._presenting) {
      if (swiped) this.step(dx < 0 ? 1 : -1);
    } else if (!swiped) this.#wake();
    else this.#perform(this._blank !== null ? { kind: 'resume' } : { kind: 'step', direction: dx < 0 ? 1 : -1 });
  }

  #requestClose(): void {
    this.dispatchEvent(new CustomEvent('close'));
  }

  #onCancel(event: Event): void {
    event.preventDefault();
    if (this._presenting) this.#leave();
    else this.#requestClose();
  }

  #onDialogClick(event: MouseEvent): void {
    if (this._presenting) {
      this.#onPresentClick(event);
      return;
    }
    // A click on the dark area around the slide closes; the slide and controls do not. Nor
    // does a press on the slide released beside it, as when selecting its text.
    const target = event.target as HTMLElement;
    if (this.#pressOnSlide) return;
    if (target === this.#dialog || target.classList.contains('stage')) this.#requestClose();
  }

  #onPress(event: PointerEvent): void {
    this.#pressOnSlide = event.target instanceof Element && event.target.closest('.slide') !== null;
  }

  protected render(): TemplateResult {
    const frame = this.#frame;
    const position = this.position;
    const path = frame ? headingPath(frame.heading).map((h) => h.title) : [];
    const steps = frame ? frame.pages.length : 1;
    const first = frame !== null && position !== null && position.step === 0 && this.#neighbour(frame.index, -1) === null;
    const last = frame !== null && position !== null && position.step === steps - 1
      && this.#neighbour(frame.index, 1) === null;
    const presenting = this._presenting;
    const name = frame ? `Slide ${frame.label}${frame.title ? `: ${frame.title}` : ''}` : 'Slide';
    const note = this._typed !== '' ? `Go to slide ${this._typed}` : this._message || (presenting ? '' : this.note);
    return html`
      <dialog
        tabindex="-1"
        aria-label=${frame ? `Slide ${frame.label}` : 'Slide'}
        @cancel=${this.#onCancel}
        @click=${this.#onDialogClick}
        @pointerdown=${this.#onPress}
      >
        <header ?inert=${presenting}>
          <div class="where" aria-live="polite">
            <span class="label" data-testid="lightbox-label">${frame?.label ?? ''}</span>
            ${steps > 1 && position ? html`<span class="steps">${position.step + 1} / ${steps}</span>` : nothing}
            ${steps > 1 && position ? partElements(this.parts, 'steps') : nothing}
            <span class="path" data-testid="lightbox-path">
              ${[...path, ...(frame?.title ? [frame.title] : [])].join(' › ')}
            </span>
          </div>
          ${partElements(this.parts, 'header')}
          ${this.copyLinks && frame ? html`
            <button class="tool" title="Copy link to this slide" aria-label="Copy link to this slide"
              @click=${() => this.dispatchEvent(new CustomEvent('copy-link', { detail: frame.index }))}>
              ${icons.link}
            </button>` : nothing}
          ${document.fullscreenEnabled ? html`
            <button class="tool present" title="Present on the full screen (F)" aria-label="Present"
              data-testid="lightbox-present" @click=${this.#present}>${icons.present}</button>` : nothing}
          <button class="tool" title="Close (Esc)" aria-label="Close" data-testid="lightbox-close"
            @click=${this.#requestClose}>${icons.close}</button>
        </header>
        <div class="stage ${presenting && !this._awake ? 'idle' : ''}" tabindex=${presenting ? '-1' : nothing}
          @fullscreenchange=${this.#onFullscreenChange} @pointermove=${this.#onPointerMove}
          @pointerdown=${this.#onPointerDown} @pointerup=${this.#onPointerUp} @pointercancel=${this.#onPointerUp}>
          <div class="slide ${presenting ? '' : slideClasses(this.parts, position)}"
            style="width:${this._size.width}px;height:${this._size.height}px">
            <canvas role="img" aria-label=${name}></canvas>
            ${presenting ? nothing : partElements(this.parts, 'overlay')}
            <div class="text textLayer" data-testid="lightbox-text" @pointerdown=${this.#onTextDown}></div>
            ${(this.#shownPicture ? [] : this._links).map((link) => {
              const style = `left:${link.left}%;top:${link.top}%;width:${link.width}%;height:${link.height}%`;
              return link.url
                ? html`<a class="pdf-link" style=${style} href=${link.url} target="_blank"
                    rel="noopener noreferrer" title=${link.url}></a>`
                : html`<a class="pdf-link" style=${style} href="#" title="Go to linked slide"
                    @click=${(event: Event) => this.#followInternal(event, link.dest)}></a>`;
            })}
          </div>
          ${presenting ? html`
            ${this._blank !== null ? html`<div class="blank ${this._blank}" data-testid="present-blank"></div>` : nothing}
            <div class="spoken" aria-live="polite">${this._blank !== null ? `Screen is ${this._blank}`
              : `${name}${steps > 1 && position ? `, step ${position.step + 1} of ${steps}` : ''}`}</div>
            <button class="tool leave" title="Leave the presentation (Esc)" aria-label="Leave the presentation"
              data-testid="present-leave" @click=${this.#leave}>${icons.leave}</button>` : html`
          <button class="nav prev" aria-label="Previous" aria-disabled=${first ? 'true' : 'false'}
            @click=${() => this.step(-1)}>${icons.prev}</button>
          <button class="nav next" aria-label="Next" aria-disabled=${last ? 'true' : 'false'}
            @click=${() => this.step(1)}>${icons.next}</button>`}
          <div class="note" role="status" data-testid="lightbox-note" ?hidden=${note === ''}>${note}</div>
        </div>
      </dialog>
    `;
  }

  static styles = [theme, ...lightboxStyles];
}

customElements.define('sectile-lightbox', SectileLightbox);

declare global {
  interface HTMLElementTagNameMap {
    'sectile-lightbox': SectileLightbox;
  }
}
