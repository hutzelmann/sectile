/*
 * The picture of the slide shown: fitted into the stage, drawn sharp, with the neighbours
 * made ahead, and the links of the PDF's page over it.
 */
import { pageAt } from '../../core/model.js';
import { resolveDestination, type PdfDocumentLike } from '../../pdf/load.js';
import { deckPages, pageIfAny } from '../pages.js';
import type { ThumbnailSource } from '../../pdf/thumbs.js';
import type { LinkBox } from '../lightbox.types.js';
import type { LightboxView } from './view.js';

/** How long a sharp slide may stay while the next one is made, before a rough preview takes over. */
const HOLD_MS = 140;

export class SlidePicture {
  readonly #view: LightboxView;
  /**
   * True after a new version of the PDF came in while a slide is shown: the picture on the
   * screen stays until the new version's sharp one is drawn.
   */
  keepShown = false;
  /** Where the last step went: the slide on that side is made ahead first. */
  direction: 1 | -1 = 1;
  #renderedKey = '';
  #sharpTimer = 0;
  /** Sharp pictures of the slide shown and its neighbours, newest last; key as #renderedKey. */
  #sharp = new Map<string, HTMLCanvasElement>();
  #pending = new Map<string, { done: Promise<HTMLCanvasElement | null>; cancel(): void }>();
  /** True while the canvas holds a sharp picture, of this slide or of the one before. */
  #holdsSharp = false;
  /** Until when the slide before may stay while the sharp picture of this one is made. */
  #holdUntil = 0;
  #holdTimer = 0;

  constructor(view: LightboxView) {
    this.#view = view;
  }

  /** Drops what was made of the slide shown, so nothing of it appears for the next one. */
  forget(): void {
    clearTimeout(this.#sharpTimer);
    clearTimeout(this.#holdTimer);
    this.dropSharp();
    this.#holdsSharp = false;
    this.#holdUntil = 0;
    this.#renderedKey = '';
  }

  /** Fits the slide into the stage, keeping the page's proportions. */
  fit(): void {
    const stage = this.#view.root.querySelector<HTMLElement>('.stage');
    if (!stage || !this.#view.thumbs) return;
    // The space inside the stage's padding.
    const style = getComputedStyle(stage);
    const availableWidth = stage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const availableHeight = stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    if (availableWidth <= 0 || availableHeight <= 0) return;
    const aspect = this.#view.aspect ?? this.#view.thumbs.aspect;
    const width = Math.floor(Math.min(availableWidth, availableHeight / aspect));
    const height = Math.floor(width * aspect);
    if (width !== this.#view.size.width || height !== this.#view.size.height) this.#view.size = { width, height };
  }

  /** Gives back the sharp pictures held and stops those being made. */
  dropSharp(): void {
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

  show(): void {
    const frame = this.#view.frame;
    const canvas = this.#view.root.querySelector<HTMLCanvasElement>('.slide > canvas');
    if (!frame || !canvas || !this.#view.thumbs || !this.#view.position || this.#view.size.width === 0) return;
    const other = this.#view.shownPicture;
    const page = other ? other.page : pageAt(this.#view.model!, frame, this.#view.position.step);
    const pixels = Math.min(4096, Math.round(this.#view.size.width * (window.devicePixelRatio || 1)));
    const name = other ? other.name : `now:${page}`;
    const key = `${name}@${pixels}`;
    if (key === this.#renderedKey && !this.keepShown) return;
    const keep = this.keepShown;
    this.keepShown = false;
    // After a rebuild the picture shown stays, as when the window is resized.
    const samePage = keep || this.#renderedKey.startsWith(`${name}@`);
    this.#renderedKey = key;
    clearTimeout(this.#sharpTimer);
    clearTimeout(this.#holdTimer);
    this.#cancelPending(key);
    const thumbs = other ? other.thumbs : this.#view.thumbs;

    if (!samePage || keep) {
      if (!keep) this.#view.links = [];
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
        const preview = other ? null : this.#view.thumbs?.peek(page);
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
    const frame = this.#view.frame;
    if (!frame || !this.#view.position || !this.#view.model || !this.#view.thumbs) return;
    const jobs: [string, ThumbnailSource, number][] = [];
    const toward = (direction: 1 | -1): void => {
      const step = this.#view.position!.step + direction;
      const model = this.#view.model!;
      let page = pageIfAny(model, frame.index, step);
      if (page === undefined) {
        const other = this.#view.neighbour(frame.index, direction);
        if (other !== null) page = pageIfAny(model, other, direction === 1 ? 0 : model.frames[other].pages.length - 1);
      }
      if (page !== undefined) jobs.push([`now:${page}@${pixels}`, this.#view.thumbs!, page]);
    };
    toward(this.direction);
    toward(this.direction === 1 ? -1 : 1);
    const picture = this.#view.picture;
    if (picture) {
      const page = pageAt(this.#view.model, frame, this.#view.position.step);
      jobs.push(picture.held
        ? [`${picture.name}@${pixels}`, picture.thumbs, picture.page]
        : [`now:${page}@${pixels}`, this.#view.thumbs, page]);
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
    if (!this.#view.doc) return;
    try {
      const proxy = await this.#view.doc.getPage(page);
      const viewport = proxy.getViewport({ scale: 1 });
      const shown = () => {
        const frame = this.#view.frame;
        return frame !== null && this.#view.position !== null && pageAt(this.#view.model!, frame, this.#view.position.step) === page;
      };
      if (shown() && viewport.width > 0) this.#view.aspect = viewport.height / viewport.width;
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
      if (shown()) this.#view.links = boxes;
    } catch {
      // A slide without readable links is still a slide.
    }
  }

  async follow(event: Event, dest: string | unknown[] | null): Promise<void> {
    event.preventDefault();
    const { doc, model, frame: from } = this.#view;
    if (!doc || !model || !from) return;
    // A link leads within the PDF it stands in.
    const source = model.sources[from.source];
    const within = await resolveDestination(doc.docs[from.source] as unknown as PdfDocumentLike, dest);
    if (within === null || within < 0 || within >= source.numPages) return;
    const page = source.firstPage + within;
    const frame = model.frames[model.frameOfPage[page]];
    // A link to a frame lands on its first page (Beamer's frame labels do), but the frame is
    // meant as a whole, as in the handout: show its final slide. A link to a later overlay
    // keeps its page.
    const step = deckPages(model, frame).indexOf(page);
    this.#view.go({ frame: frame.index, step: step <= 0 ? frame.pages.length - 1 : step });
  }
}
