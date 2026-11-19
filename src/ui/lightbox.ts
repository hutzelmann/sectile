import { LitElement, css, html, nothing, type PropertyValues } from 'lit';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { headingPath, type DocumentModel, type Frame } from '../core/model.js';
import { resolveDestination, type PdfDocumentLike } from '../pdf/load.js';
import type { ThumbnailSource } from '../pdf/thumbs.js';
import { icons } from './icons.js';
import { theme } from './theme.js';

interface LinkBox {
  left: number;
  top: number;
  width: number;
  height: number;
  url: string | null;
  dest: string | unknown[] | null;
}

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
  declare _links: LinkBox[];
  declare _size: { width: number; height: number };
  /** Height by width of the page shown; pages of one PDF may differ. */
  declare _aspect: number | null;

  #render: { cancel(): void } | null = null;
  #renderedKey = '';
  #resize: ResizeObserver | null = null;
  #swipe: { id: number; x: number; y: number } | null = null;
  #pointers = 0;
  #sharpTimer = 0;

  constructor() {
    super();
    this.model = null;
    this.doc = null;
    this.thumbs = null;
    this.order = [];
    this.position = null;
    this.copyLinks = false;
    this.note = '';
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
    this.#render?.cancel();
    this.#render = null;
    clearTimeout(this.#sharpTimer);
    this.#renderedKey = '';
    this.#swipe = null;
    if (this._links.length) this._links = [];
    if (this._aspect !== null) this._aspect = null;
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
    if (changed.has('_aspect')) this.#fit();
    if (changed.has('position') || changed.has('_size')) this.#show();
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

  #show(): void {
    const frame = this.#frame;
    const canvas = this.renderRoot.querySelector<HTMLCanvasElement>('canvas');
    if (!frame || !canvas || !this.thumbs || !this.position || this._size.width === 0) return;
    const page = frame.pages[this.position.step];
    const pixels = Math.min(4096, Math.round(this._size.width * (window.devicePixelRatio || 1)));
    const key = `${page}@${pixels}`;
    if (key === this.#renderedKey) return;
    const samePage = this.#renderedKey.startsWith(`${page}@`);
    this.#renderedKey = key;
    this.#render?.cancel();
    clearTimeout(this.#sharpTimer);

    if (!samePage) {
      // Show the grid's preview at once; the sharp rendering replaces it.
      const preview = this.thumbs.peek(page);
      if (preview && preview.image.width > 0) {
        canvas.width = preview.image.width;
        canvas.height = preview.image.height;
        canvas.getContext('2d')?.drawImage(preview.image, 0, 0);
      } else {
        canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
      }
      canvas.dataset.sharp = 'false';
      this._links = [];
      void this.#loadLinks(page);
    }
    const thumbs = this.thumbs;
    // A short delay keeps fast stepping from rendering every slide passed.
    this.#sharpTimer = window.setTimeout(() => {
      const job = thumbs.renderLarge(page, pixels, canvas);
      this.#render = job;
      void job.done.then((done) => {
        if (done && this.#renderedKey === key) canvas.dataset.sharp = 'true';
      });
    }, samePage ? 120 : 30);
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
            <span class="path" data-testid="lightbox-path">
              ${[...path, ...(frame?.title ? [frame.title] : [])].join(' › ')}
            </span>
          </div>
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
          <div class="slide" style="width:${this._size.width}px;height:${this._size.height}px">
            <canvas role="img" aria-label=${frame ? `Slide ${frame.label}${frame.title ? `: ${frame.title}` : ''}` : 'Slide'}></canvas>
            ${this._links.map((link) => {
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
      border-radius: 6px;
      overflow: hidden;
      box-shadow: 0 0 0 1px rgb(255 255 255 / 0.08), 0 16px 48px rgb(0 0 0 / 0.6);
    }
    canvas {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: contain;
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
