import { LitElement, css, html, nothing, type PropertyValues } from 'lit';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { headingPath, type DocumentModel, type Frame } from '../core/model.js';
import { resolveDestination, type PdfDocumentLike } from '../pdf/load.js';
import type { ThumbnailSource } from '../pdf/thumbs.js';
import {
  SPOTLIGHT_DIM, SPOTLIGHT_GROW, SPOTLIGHT_MOVED_GROW, SPOTLIGHT_MOVED_LEVEL, SPOTLIGHT_MOVED_SOFT, SPOTLIGHT_SOFT,
  type SpotlightBox, type SpotlightProvider, type SpotlightRegions,
} from '../core/spotlight.js';
import { icons } from './icons.js';
import type { Mark, MarkTone } from '../core/marks.js';

/** A mark of the slide in the lightbox, as the viewer settled it. */
export interface LightboxMark {
  mark: Mark;
  /** Name of its kind. */
  name: string;
  tone: MarkTone;
  /** Its step, or null for a mark on the whole slide. */
  step: number | null;
}

type PageSize = { width: number; height: number };
import { theme } from './theme.js';

interface LinkBox {
  left: number;
  top: number;
  width: number;
  height: number;
  url: string | null;
  dest: string | unknown[] | null;
}

/** How long a sharp slide may stay while the next one is made, before a rough preview takes over. */
const HOLD_MS = 140;

export interface LightboxPosition {
  frame: number;
  step: number;
}

/**
 * Shows one slide large in a modal dialog. Steps through overlay steps and frames and
 * makes the links on the slide work.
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
    baseThumbs: { attribute: false },
    basePage: { attribute: false },
    baseLabel: { type: String },
    spotlight: { attribute: false },
    marks: { attribute: false },
    _before: { state: true },
    _spot: { state: true },
    _spotOn: { state: true },
    _links: { state: true },
    _size: { state: true },
    _aspect: { state: true },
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
  /** Renders the earlier version of the deck, when the slide shown changed against it. */
  declare baseThumbs: ThumbnailSource | null;
  /** Page (0-based) of the earlier version that holds the slide shown, or null when it has none. */
  declare basePage: number | null;
  /** Page label of that slide in the earlier version. */
  declare baseLabel: string;
  /** Tells where the slide shown differs from its earlier version; null: nothing is dimmed. */
  declare spotlight: SpotlightProvider | null;
  /** The shown marks of the slide shown, those on a step included. */
  declare marks: readonly LightboxMark[];
  /** What differs on the slide shown, with the page sizes in points, once it is known. */
  declare _spot: { key: string; regions: SpotlightRegions; before: PageSize; after: PageSize } | null;
  /** Whether what did not change is dimmed. */
  declare _spotOn: boolean;
  /** True while the earlier version of the slide is shown. */
  declare _before: boolean;
  declare _links: LinkBox[];
  declare _size: { width: number; height: number };
  /** Height by width of the page shown; pages of one PDF may differ. */
  declare _aspect: number | null;

  #renderedKey = '';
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

  constructor() {
    super();
    this.model = null;
    this.doc = null;
    this.thumbs = null;
    this.order = [];
    this.position = null;
    this.copyLinks = false;
    this.note = '';
    this.baseThumbs = null;
    this.basePage = null;
    this.baseLabel = '';
    this.spotlight = null;
    this.marks = [];
    this._spot = null;
    // On whenever the page is opened: turning it off is for a look at the plain slide, not a
    // setting. An "off" that outlived the visit would hide the feature.
    this._spotOn = true;
    this._before = false;
    this._links = [];
    this._size = { width: 0, height: 0 };
    this._aspect = null;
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
    if (this._links.length) this._links = [];
    if (this._aspect !== null) this._aspect = null;
  }

  /** True when the slide shown has an earlier version to look at. */
  get #comparable(): boolean {
    return this.baseThumbs !== null && this.basePage !== null;
  }

  protected willUpdate(changed: PropertyValues): void {
    // Each slide opens in its current version.
    const moved = changed.has('position')
      && (changed.get('position') as LightboxPosition | null | undefined)?.frame !== this.position?.frame;
    if (this._before && (moved || !this.#comparable)) this._before = false;
  }

  #spotKey = '';

  /** Asks where the slide shown differs from its earlier version. */
  #loadSpot(): void {
    const frame = this.#frame;
    const provider = this.spotlight;
    const basePage = this.basePage;
    const page = frame && this.position ? frame.pages[this.position.step] : null;
    const key = provider && this.thumbs && this.baseThumbs && page !== null && page !== undefined && basePage !== null
      ? `${page}:${basePage}` : '';
    // The same pages of the same two versions, asked of the same tool: nothing new to learn.
    const asked = [provider, this.thumbs, this.baseThumbs] as const;
    if (key === this.#spotKey && asked.every((value, i) => value === this.#spotAsked[i])) return;
    this.#spotKey = key;
    this.#spotAsked = asked;
    if (this._spot) this._spot = null;
    if (key === '') return;
    const thumbs = this.thumbs!;
    const baseThumbs = this.baseThumbs!;
    void Promise.all([
      provider!({ page: page!, basePage: basePage! }),
      thumbs.pageSize?.(page!) ?? null,
      baseThumbs.pageSize?.(basePage!) ?? null,
    ]).then(([regions, after, before]) => {
      if (this.#spotKey !== key || !regions || !after || !before) return;
      this._spot = { key, regions, before, after };
    }).catch(() => {
      // No answer: before and after show as they are.
    });
  }
  #spotAsked: readonly unknown[] = [];

  /** The side of the spotlight that belongs to the version shown, when there is something to dim. */
  get #spotSide(): { boxes: readonly SpotlightBox[]; moved: readonly SpotlightBox[]; size: PageSize } | null {
    const spot = this._spot;
    if (!spot || !this.#comparable) return null;
    const side = this._before ? spot.regions.before : spot.regions.after;
    if (side.whole || side.boxes.length + side.moved.length === 0) return null;
    return { boxes: side.boxes, moved: side.moved, size: this._before ? spot.before : spot.after };
  }

  /** Remarks of the spotlight tool on the version shown. */
  get #spotNotes(): string {
    const spot = this._spot;
    if (!spot || !this._spotOn) return '';
    return (this._before ? spot.regions.before : spot.regions.after).notes.join(' ');
  }

  /**
   * Dims what did not change: a dark veil over the slide with soft-edged holes where it
   * changed, and half-open ones where something only moved.
   */
  #drawSpot(): void {
    const canvas = this.renderRoot.querySelector<HTMLCanvasElement>('canvas.spot');
    if (!canvas) return;
    const side = this._spotOn ? this.#spotSide : null;
    const width = Math.round(this._size.width * Math.min(2, window.devicePixelRatio || 1));
    const height = Math.round(this._size.height * Math.min(2, window.devicePixelRatio || 1));
    const key = side ? `${this._spot!.key}:${this._before}:${width}x${height}` : '';
    if (key === (canvas.dataset.key ?? '')) return;
    canvas.dataset.key = key;
    canvas.toggleAttribute('data-lit', side !== null);
    const context = canvas.getContext('2d');
    if (!side || !context || width === 0) {
      canvas.width = canvas.height = 0;
      return;
    }
    canvas.width = width;
    canvas.height = height;
    const scale = width / side.size.width;
    context.fillStyle = `rgb(0 0 0 / ${1 - SPOTLIGHT_DIM})`;
    context.fillRect(0, 0, width, height);
    context.globalCompositeOperation = 'destination-out';
    const open = (boxes: readonly SpotlightBox[], grow: number, soft: number, level: number): void => {
      if (boxes.length === 0) return;
      const g = grow * scale;
      context.filter = `blur(${(soft * scale).toFixed(1)}px)`;
      context.fillStyle = `rgb(0 0 0 / ${level})`;
      // One path, so that areas that overlap are opened once.
      context.beginPath();
      for (const [x0, y0, x1, y1] of boxes) {
        context.roundRect(x0 * scale - g, y0 * scale - g, (x1 - x0) * scale + 2 * g, (y1 - y0) * scale + 2 * g, g);
      }
      context.fill('nonzero');
    };
    open(side.moved, SPOTLIGHT_MOVED_GROW, SPOTLIGHT_MOVED_SOFT, SPOTLIGHT_MOVED_LEVEL);
    open(side.boxes, SPOTLIGHT_GROW, SPOTLIGHT_SOFT, 1);
    context.filter = 'none';
    context.globalCompositeOperation = 'source-over';
  }

  #toggleSpot(): void {
    this._spotOn = !this._spotOn;
  }

  #setBefore(before: boolean): void {
    if (this.#comparable) this._before = before;
  }

  protected updated(changed: PropertyValues): void {
    const dialog = this.#dialog;
    if (!dialog) return;
    if (this.position && !dialog.open) {
      dialog.showModal();
      this.#fit();
      // Keys are taken from the whole window while the lightbox is open. Not every browser
      // moves focus into a dialog when it opens, and the reader may click outside it.
      window.addEventListener('keydown', this.#onWindowKey, true);
    } else if (!this.position && dialog.open) {
      dialog.close();
    }
    if (!this.position) window.removeEventListener('keydown', this.#onWindowKey, true);
    if (changed.has('doc') || (changed.has('position') && !this.position)) this.#forget();
    if (changed.has('thumbs') || changed.has('baseThumbs')) this.#dropSharp();
    if (changed.has('position')) {
      const old = changed.get('position') as LightboxPosition | null | undefined;
      const now = this.position;
      if (old && now) this.#direction = now.frame < old.frame || (now.frame === old.frame && now.step < old.step) ? -1 : 1;
    }
    if (changed.has('_aspect')) this.#fit();
    if (changed.has('position') || changed.has('_size') || changed.has('_before') || changed.has('basePage')) this.#show();
    if (changed.has('position') || changed.has('basePage') || changed.has('spotlight') || changed.has('baseThumbs')) this.#loadSpot();
    this.#drawSpot();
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
    const canvas = this.renderRoot.querySelector<HTMLCanvasElement>('canvas:not(.spot)');
    if (!frame || !canvas || !this.thumbs || !this.position || this._size.width === 0) return;
    const before = this._before && this.baseThumbs !== null && this.basePage !== null;
    const page = before ? this.basePage! : frame.pages[this.position.step];
    const pixels = Math.min(4096, Math.round(this._size.width * (window.devicePixelRatio || 1)));
    const name = `${before ? 'before' : 'now'}:${page}`;
    const key = `${name}@${pixels}`;
    if (key === this.#renderedKey) return;
    const samePage = this.#renderedKey.startsWith(`${name}@`);
    this.#renderedKey = key;
    clearTimeout(this.#sharpTimer);
    clearTimeout(this.#holdTimer);
    this.#cancelPending(key);
    const thumbs = before ? this.baseThumbs! : this.thumbs;

    if (!samePage) {
      this._links = [];
      // Links belong to the current version; the earlier one is only looked at.
      if (!before) void this.#loadLinks(page);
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
        const preview = before ? null : this.thumbs?.peek(page);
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
    if (samePage) this.#sharpTimer = window.setTimeout(start, 120);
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
    if (this.baseThumbs !== null && this.basePage !== null) {
      jobs.push(this._before
        ? [`now:${frame.pages[this.position.step]}@${pixels}`, this.thumbs, frame.pages[this.position.step]]
        : [`before:${this.basePage}@${pixels}`, this.baseThumbs, this.basePage]);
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
    this.#go({ frame: frame.index, step: frame.pages.indexOf(page) });
  }

  #go(position: LightboxPosition): void {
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

  #onWindowKey = (event: KeyboardEvent): void => {
    if (!this.position) return;
    this.#onKey(event);
    // Escape closes also where the browser's own handling of the dialog does not get it.
    if (event.key === 'Escape' && !event.defaultPrevented) {
      event.preventDefault();
      this.#requestClose();
    }
    // Handled here; the page behind must not act on the same key.
    if (event.defaultPrevented) event.stopPropagation();
  };

  #onKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.composedPath()[0];
    const onButton = target instanceof HTMLElement && (target.tagName === 'BUTTON' || target.tagName === 'A');
    switch (event.key) {
      case 'ArrowRight': case 'PageDown': this.step(1); break;
      case 'ArrowLeft': case 'PageUp': this.step(-1); break;
      case ' ': if (onButton) return; this.step(event.shiftKey ? -1 : 1); break;
      case 'ArrowDown': this.stepFrame(1); break;
      case 'ArrowUp': this.stepFrame(-1); break;
      case 'b': case 'B': if (!this.#comparable) return; this.#setBefore(!this._before); break;
      case 's': case 'S': if (!this.#comparable || !this.spotlight) return; this.#toggleSpot(); break;
      case 'Home': if (this.order.length) this.#go({ frame: this.order[0], step: 0 }); break;
      case 'End': {
        const last = this.order[this.order.length - 1];
        if (last !== undefined && this.model) this.#go({ frame: last, step: this.model.frames[last].pages.length - 1 });
        break;
      }
      default: return;
    }
    event.preventDefault();
  }

  #onPointerDown(event: PointerEvent): void {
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
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) this.step(dx < 0 ? 1 : -1);
  }

  #requestClose(): void {
    this.dispatchEvent(new CustomEvent('close'));
  }

  #onDialogClick(event: MouseEvent): void {
    // A click on the dark area around the slide closes; the slide and controls do not.
    const target = event.target as HTMLElement;
    if (target === this.#dialog || target.classList.contains('stage')) this.#requestClose();
  }

  protected render() {
    const frame = this.#frame;
    const position = this.position;
    const path = frame ? headingPath(frame.heading).map((h) => h.title) : [];
    const steps = frame ? frame.pages.length : 1;
    const first = frame !== null && position !== null && position.step === 0 && this.#neighbour(frame.index, -1) === null;
    const last = frame !== null && position !== null && position.step === steps - 1
      && this.#neighbour(frame.index, 1) === null;
    return html`
      <dialog
        aria-label=${frame ? `Slide ${frame.label}` : 'Slide'}
        @cancel=${(event: Event) => { event.preventDefault(); this.#requestClose(); }}
        @click=${this.#onDialogClick}
      >
        <header>
          <div class="where" aria-live="polite">
            <span class="label" data-testid="lightbox-label">${frame?.label ?? ''}</span>
            ${steps > 1 && position ? html`<span class="steps">${position.step + 1} / ${steps}</span>` : nothing}
            ${steps > 1 && position ? this.#renderMarkSteps(steps, position.step) : nothing}
            <span class="path" data-testid="lightbox-path">
              ${[...path, ...(frame?.title ? [frame.title] : [])].join(' › ')}
            </span>
          </div>
          ${this.#renderMarks(position?.step ?? 0)}
          ${this.#comparable ? html`
            <div class="versions" role="group" aria-label="Version of this slide" data-testid="lightbox-versions">
              <button aria-pressed=${this._before ? 'true' : 'false'} data-testid="lightbox-before"
                title="Show this slide as it was (B)" @click=${() => this.#setBefore(true)}>Before</button>
              <button aria-pressed=${this._before ? 'false' : 'true'} data-testid="lightbox-after"
                title="Show this slide as it is now (B)" @click=${() => this.#setBefore(false)}>After</button>
            </div>
            ${this.spotlight ? html`
              <div class="versions">
                <button aria-pressed=${this._spotOn ? 'true' : 'false'} data-testid="lightbox-spotlight"
                  title="Dim what did not change, so the change stands out (S)"
                  @click=${() => this.#toggleSpot()}>Spotlight</button>
              </div>` : nothing}` : nothing}
          ${this.copyLinks && frame ? html`
            <button class="tool" title="Copy link to this slide" aria-label="Copy link to this slide"
              @click=${() => this.dispatchEvent(new CustomEvent('copy-link', { detail: frame.index }))}>
              ${icons.link}
            </button>` : nothing}
          <button class="tool" title="Close (Esc)" aria-label="Close" data-testid="lightbox-close"
            @click=${this.#requestClose}>${icons.close}</button>
        </header>
        <div class="stage" @pointerdown=${this.#onPointerDown} @pointerup=${this.#onPointerUp}
          @pointercancel=${this.#onPointerUp}>
          <div class="slide ${this.#comparable ? (this._before ? 'before' : 'after') : ''}"
            style="width:${this._size.width}px;height:${this._size.height}px">
            ${this.#comparable ? html`
              <span class="version" data-testid="lightbox-version">${this._before
                ? `Before${this.baseLabel ? ` · was ${this.baseLabel}` : ''}` : 'After · now'}${this.#spotNotes ? ` ${this.#spotNotes}` : ''}</span>` : nothing}
            <canvas role="img" aria-label=${frame ? `Slide ${frame.label}${frame.title ? `: ${frame.title}` : ''}` : 'Slide'}></canvas>
            ${this.spotlight ? html`<canvas class="spot" data-testid="lightbox-spot" aria-hidden="true"></canvas>` : nothing}
            ${(this._before ? [] : this._links).map((link) => {
              const style = `left:${link.left}%;top:${link.top}%;width:${link.width}%;height:${link.height}%`;
              return link.url
                ? html`<a class="pdf-link" style=${style} href=${link.url} target="_blank"
                    rel="noopener noreferrer" title=${link.url}></a>`
                : html`<a class="pdf-link" style=${style} href="#" title="Go to linked slide"
                    @click=${(event: Event) => this.#followInternal(event, link.dest)}></a>`;
            })}
          </div>
          <button class="nav prev" aria-label="Previous" aria-disabled=${first ? 'true' : 'false'}
            @click=${() => this.step(-1)}>${icons.prev}</button>
          <button class="nav next" aria-label="Next" aria-disabled=${last ? 'true' : 'false'}
            @click=${() => this.step(1)}>${icons.next}</button>
          <div class="note" role="status" data-testid="lightbox-note" ?hidden=${this.note === ''}>${this.note}</div>
        </div>
      </dialog>
    `;
  }

  /** The marks of the slide shown, as tags: those on the slide, and those on the step shown. */
  #renderMarks(step: number) {
    const marks = this.marks.filter((mark) => mark.step === null || mark.step === step);
    if (marks.length === 0) return nothing;
    return html`
      <div class="marks" role="group" aria-label="Marks" data-testid="lightbox-marks">
        ${marks.map(({ mark, name, tone, step: at }) => {
          const line = `${name}${at === null ? '' : ` (step ${at + 1})`}${mark.text ? `: ${mark.text}` : ''}`;
          return html`<button class="marktag tone-${tone}" data-testid="lightbox-mark" aria-label=${line} title=${line}
            @click=${() => this.dispatchEvent(new CustomEvent<Mark>('mark-activate', { detail: mark }))}>${name}</button>`;
        })}
      </div>`;
  }

  /** A pip per step, filled for the steps that hold marks of their own. */
  #renderMarkSteps(steps: number, current: number) {
    // The marks come most important first: the first on a step gives its tone.
    const marked = new Map<number, MarkTone>();
    for (const mark of this.marks) if (mark.step !== null && !marked.has(mark.step)) marked.set(mark.step, mark.tone);
    if (marked.size === 0) return nothing;
    const name = `Steps with marks: ${[...marked.keys()].sort((a, b) => a - b).map((step) => step + 1).join(', ')}`;
    return html`<span class="mark-steps" data-testid="lightbox-mark-steps" role="img" aria-label=${name} title=${name}>${
      Array.from({ length: steps }, (_, step) => html`<i class="${marked.has(step) ? `has tone-${marked.get(step)}` : ''} ${step === current ? 'current' : ''}"></i>`)}</span>`;
  }

  static styles = [theme, css`
    dialog {
      width: 100vw;
      height: 100vh;
      height: 100dvh;
      max-width: none;
      max-height: none;
      margin: 0;
      padding: 0;
      border: 0;
      background: var(--_lightbox-bg);
      color: var(--_lightbox-fg);
      overflow: hidden;
    }
    dialog[open] {
      display: flex;
      flex-direction: column;
    }
    dialog::backdrop {
      background: var(--_lightbox-bg);
    }
    header {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 8px 12px 8px 20px;
      min-height: 52px;
      box-sizing: border-box;
    }
    .where {
      flex: 1;
      min-width: 0;
      display: flex;
      align-items: baseline;
      gap: 10px;
      white-space: nowrap;
    }
    .label {
      padding: 2px 8px;
      border-radius: 999px;
      background: rgb(255 255 255 / 0.14);
      font-size: 12px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    .steps {
      opacity: 0.7;
      font-variant-numeric: tabular-nums;
    }
    .mark-steps {
      display: inline-flex;
      align-self: center;
      gap: 3px;
    }
    .mark-steps i {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      box-sizing: border-box;
      border: 1px solid rgb(255 255 255 / 0.45);
    }
    .mark-steps i.has {
      border-color: var(--_tone);
      background: var(--_tone);
    }
    .mark-steps i.current {
      outline: 1.5px solid var(--_lightbox-fg);
      outline-offset: 1px;
    }
    .marks {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      min-width: 0;
    }
    .marktag {
      max-width: 220px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      padding: 2px 10px 3px;
      border: 1.5px solid var(--_tone);
      border-radius: 999px;
      background: color-mix(in srgb, var(--_tone) 28%, transparent);
      color: var(--_lightbox-fg);
      font: inherit;
      font-size: 12.5px;
      font-weight: 650;
      cursor: pointer;
    }
    .marktag:focus-visible {
      outline: 2px solid var(--_lightbox-fg);
      outline-offset: 2px;
    }
    .tone-neutral { --_tone: var(--_tone-neutral); }
    .tone-info { --_tone: var(--_tone-info); }
    .tone-success { --_tone: var(--_tone-success); }
    .tone-warning { --_tone: var(--_tone-warning); }
    .tone-error { --_tone: var(--_tone-error); }
    .path {
      overflow: hidden;
      text-overflow: ellipsis;
      opacity: 0.85;
    }
    .tool, .nav {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: inherit;
      cursor: pointer;
    }
    .tool {
      width: 36px;
      height: 36px;
      flex: none;
      border-radius: 8px;
    }
    .tool:hover, .nav:hover:not([aria-disabled='true']) {
      background: rgb(255 255 255 / 0.16);
    }
    .tool:focus-visible, .nav:focus-visible, .pdf-link:focus-visible {
      outline: 2px solid var(--_accent);
      outline-offset: 1px;
    }
    .stage {
      position: relative;
      flex: 1;
      min-height: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0 24px 24px;
      touch-action: pan-y pinch-zoom;
    }
    @media (max-width: 640px) {
      .stage { padding: 0 8px 8px; }
      header { padding-left: 12px; }
    }
    .slide {
      position: relative;
      flex: none;
      background: #fff;
      /* Square, like the slide: rounded corners would cut off what is drawn into them. */
      overflow: hidden;
      box-shadow: 0 0 0 1px rgb(255 255 255 / 0.08), 0 16px 48px rgb(0 0 0 / 0.6);
    }
    canvas {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
    /* The veil of the spotlight lies over the slide and under its links. */
    canvas.spot {
      position: absolute;
      inset: 0;
      pointer-events: none;
    }
    canvas.spot:not([data-lit]) {
      display: none;
    }
    /* Before and after: a switch in the header, and a frame and a tag on the slide itself. */
    .versions {
      flex: none;
      display: inline-flex;
      margin-right: 6px;
      border-radius: 8px;
      box-shadow: 0 0 0 1px rgb(255 255 255 / 0.25);
      overflow: hidden;
    }
    .versions button {
      height: 30px;
      padding: 0 12px;
      border: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }
    .versions button:hover {
      background: rgb(255 255 255 / 0.16);
    }
    .versions button[aria-pressed='true'] {
      background: #f1f3f5;
      color: #16181c;
    }
    .versions button:focus-visible {
      outline: 2px solid var(--_accent);
      outline-offset: -2px;
    }
    .slide.after {
      box-shadow: 0 0 0 3px var(--_change-changed), 0 16px 48px rgb(0 0 0 / 0.6);
    }
    .slide.before {
      box-shadow: 0 0 0 3px var(--_change-removed), 0 16px 48px rgb(0 0 0 / 0.6);
    }
    .version {
      position: absolute;
      z-index: 1;
      top: 0;
      left: 0;
      padding: 3px 10px 4px;
      background: var(--_change-changed);
      color: var(--_change-fg);
      font-size: 12px;
      font-weight: 700;
      pointer-events: none;
    }
    .before .version {
      background: var(--_change-removed);
    }
    .pdf-link {
      position: absolute;
      border-radius: 2px;
    }
    .pdf-link:hover {
      background: rgb(60 130 255 / 0.18);
      outline: 1px solid rgb(60 130 255 / 0.6);
    }
    .nav {
      position: absolute;
      top: 50%;
      width: 44px;
      height: 44px;
      margin-top: -22px;
      border-radius: 50%;
      background: rgb(20 22 26 / 0.6);
      color: #fff;
      backdrop-filter: blur(6px);
      box-shadow: 0 0 0 1px rgb(255 255 255 / 0.14);
    }
    .nav.prev { left: 34px; }
    .nav.next { right: 34px; }
    .nav[aria-disabled='true'] {
      opacity: 0.25;
      cursor: default;
    }
    @media (hover: none) {
      /* Touch readers swipe; the buttons stay for assistive technology. */
      .nav:not(:focus-visible) {
        opacity: 0;
        pointer-events: none;
      }
    }
    .note {
      position: absolute;
      left: 50%;
      bottom: 18px;
      transform: translateX(-50%);
      max-width: 90%;
      padding: 8px 14px;
      border-radius: 8px;
      background: #f1f3f5;
      color: #16181c;
      box-shadow: 0 2px 12px rgb(0 0 0 / 0.4);
      overflow-wrap: anywhere;
    }
    .note[hidden] {
      display: none;
    }
  `];
}

customElements.define('sectile-lightbox', SectileLightbox);

declare global {
  interface HTMLElementTagNameMap {
    'sectile-lightbox': SectileLightbox;
  }
}
