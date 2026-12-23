import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { samePixels } from '../core/pixels.js';
import { enhance, enhanceStrength } from './enhance.js';
import { joinPages, type Pages } from './joined.js';
import { decodePicture, encodePicture, type RenderStore } from './store.js';

/**
 * Version of the code that draws previews (rendering, oversampling, sharpening). Bump it with
 * any change to how a preview looks: kept previews of another version are never shown.
 */
const PREVIEW_VERSION = 1;

/** A rendered preview of one page. */
export interface Thumbnail {
  image: HTMLCanvasElement;
  /** Width in device pixels the preview was rendered at. */
  width: number;
}

/**
 * Where page previews come from. The viewer only talks to this interface, so previews
 * rendered ahead of time can replace rendering in the browser later.
 */
export interface ThumbnailSource {
  /** Page height divided by page width, taken from the first page. */
  readonly aspect: number;
  /** The preview held for a page (0-based), if any. Marks it as recently used. */
  peek(page: number): Thumbnail | null;
  /**
   * Declares which previews are wanted now, most important first, with their width in
   * device pixels. Replaces earlier wishes; previews no longer wanted are not rendered.
   * `later` names previews to make ahead when nothing else is to do, most important first:
   * one at a time, with pauses, and only as far as the cache has room for them.
   */
  want(pages: ReadonlyMap<number, number>, later?: ReadonlyMap<number, number>): void;
  /** Called whenever a wanted preview has become available. */
  onReady: ((page: number) => void) | null;
  /** Resolves when no preview is being rendered or waiting. */
  whenIdle(): Promise<void>;
  /** Width and height of a page (0-based) in PDF points, or null when it cannot be read. */
  pageSize?(page: number): Promise<{ width: number; height: number } | null>;
  /** Renders one page large, outside the cache. The returned handle can be cancelled. */
  renderLarge(page: number, width: number, target: HTMLCanvasElement): { done: Promise<boolean>; cancel(): void };
  destroy(): void;
}

export interface PdfThumbnailOptions {
  /** Upper bound for the pixels held in the cache. */
  maxPixels?: number;
  /**
   * Make the previews named as `later` in `want` ahead (default: yes, except on a small
   * device, where they are made when they come into view, to spare battery and memory).
   */
  ahead?: boolean;
  /**
   * Sharpen and darken small previews so that their text is easier to read (default).
   * `false` shows them as rendered, true to the colours of the PDF.
   */
  enhance?: boolean;
  /**
   * A store to take previews from and to keep them in, under a key that names the PDF's
   * content. For joined pages the key is a function: the key of a deck page's PDF and the
   * page within it, or null when nothing of that PDF is kept.
   */
  kept?: { store: RenderStore; key: string | ((page: number) => KeptPage | null) };
}

export interface KeptPage { key: string; page: number }

/** The store as the source uses it: each key taken into use when first asked for. */
class Kept {
  readonly store: RenderStore;
  readonly variant: string;
  #at: (page: number) => KeptPage | null;
  #releases = new Map<string, () => void>();

  constructor({ store, key }: NonNullable<PdfThumbnailOptions['kept']>, variant: string) {
    this.store = store;
    this.variant = variant;
    this.#at = typeof key === 'function' ? key : (page) => ({ key, page });
    // The only key is in use from the start, before anything is asked for.
    if (typeof key === 'string') this.#use(key);
  }

  at(page: number): KeptPage | null {
    const at = this.#at(page);
    if (at) this.#use(at.key);
    return at;
  }

  release(): void {
    for (const release of this.#releases.values()) release();
    this.#releases.clear();
  }

  #use(key: string): void {
    if (!this.#releases.has(key)) this.#releases.set(key, this.store.use(key));
  }
}

/** Renders previews with PDF.js, on demand, and keeps a bounded cache of them. */
export class PdfThumbnailSource implements ThumbnailSource {
  onReady: ((page: number) => void) | null = null;
  readonly aspect: number;

  #pages: Pages;
  #cache = new Map<number, Thumbnail>();
  #pixels = 0;
  #maxPixels: number;
  #enhance: boolean;
  #wanted: ReadonlyMap<number, number> = new Map();
  #later: ReadonlyMap<number, number> = new Map();
  #ahead: boolean;
  #filling = false;
  #fillStep: Promise<boolean> | null = null;
  #busy = false;
  #destroyed = false;
  #idleWaiters: (() => void)[] = [];
  #large = new Set<RenderTask>();
  #kept: Kept | null = null;
  /** Previews rendered with PDF.js, and previews taken from the store. */
  renderedCount = 0;
  keptCount = 0;
  /**
   * Pages whose preview was carried over from an earlier version of the PDF and is not
   * checked yet: shown, but rendered again as if missing.
   */
  #provisional = new Set<number>();
  /** Previews carried over, and of these the ones found the same and the ones replaced. */
  carriedCount = 0;
  confirmedCount = 0;
  replacedCount = 0;

  constructor(doc: PDFDocumentProxy | Pages, aspect: number, options: PdfThumbnailOptions = {}) {
    this.#pages = 'where' in doc ? doc : joinPages([doc]);
    this.aspect = aspect;
    this.#maxPixels = options.maxPixels ?? defaultMaxPixels();
    this.#ahead = options.ahead ?? !smallDevice();
    this.#enhance = options.enhance ?? true;
    if (options.kept) this.#kept = new Kept(options.kept, `v${PREVIEW_VERSION}${this.#enhance ? 'e' : 'p'}`);
  }

  /**
   * Creates the source with the aspect ratio of the first page; of joined pages, of the first
   * page of the PDF with the most pages.
   */
  static async create(doc: PDFDocumentProxy | Pages, options?: PdfThumbnailOptions): Promise<PdfThumbnailSource> {
    let aspect = 9 / 16;
    try {
      const page = await ('where' in doc ? doc.getPage(firstOfLargest(doc)) : doc.getPage(1));
      const viewport = page.getViewport({ scale: 1 });
      if (viewport.width > 0 && viewport.height > 0) aspect = viewport.height / viewport.width;
    } catch {
      // Keep the default; the first render will report the real problem.
    }
    return new PdfThumbnailSource(doc, aspect, options);
  }

  peek(page: number): Thumbnail | null {
    const hit = this.#cache.get(page);
    if (!hit) return null;
    // Re-insert to mark as most recently used.
    this.#cache.delete(page);
    this.#cache.set(page, hit);
    return hit;
  }

  /**
   * Gives up the previews held, for a source of the next version of the PDF to carry over.
   * They are not cleared: the caller owns them now.
   */
  handOver(): Map<number, Thumbnail> {
    const held = new Map(this.#cache);
    this.#cache.clear();
    this.#pixels = 0;
    this.#provisional.clear();
    return held;
  }

  /**
   * Takes previews of an earlier version of the PDF, by page of this one. They are shown
   * until checked: each is rendered again when wanted or made ahead, and kept when the new
   * rendering looks the same, else replaced.
   */
  carry(previews: ReadonlyMap<number, Thumbnail>): void {
    if (this.#destroyed) return;
    for (const [page, thumbnail] of previews) {
      if (thumbnail.image.width === 0) continue;
      this.#store(page, thumbnail);
      if (!this.#cache.has(page)) continue; // pushed out at once: no room
      this.#provisional.add(page);
      this.carriedCount++;
    }
    void this.#pump();
  }

  /** Whether previews out of view are made ahead when idle. */
  get makesAhead(): boolean {
    return this.#ahead;
  }

  /** Pages whose carried-over preview is not checked yet. */
  get provisionalPages(): ReadonlySet<number> {
    return this.#provisional;
  }

  want(pages: ReadonlyMap<number, number>, later: ReadonlyMap<number, number> = new Map()): void {
    this.#wanted = pages;
    this.#later = this.#ahead ? later : new Map();
    void this.#pump();
  }

  /** The first preview to make ahead that is missing and fits into the cache, or null. */
  #nextLater(): { page: number; width: number } | null {
    for (const [page, wish] of this.#later) {
      const width = Math.max(1, Math.round(wish));
      const hit = this.#cache.get(page);
      if (hit && !this.#provisional.has(page) && Math.abs(hit.width - width) <= 1) continue;
      // Made ahead, a preview must not push out one that is there: when the cache is
      // full, that is all. A large zoom leaves room for the neighbourhood only.
      const size = width * Math.max(1, Math.round(width * this.aspect));
      const freed = hit ? hit.image.width * hit.image.height : 0;
      return this.#pixels - freed + size <= this.#maxPixels * AHEAD_SHARE ? { page, width } : null;
    }
    return null;
  }

  /**
   * Makes previews ahead while nothing is wanted: one, a pause, the next. Whatever is
   * wanted meanwhile goes first; the preview in the making is finished before.
   */
  async #fill(): Promise<void> {
    if (this.#filling || this.#destroyed) return;
    this.#filling = true;
    try {
      for (;;) {
        await pause();
        if (this.#destroyed) return;
        if (this.#busy || this.#next() !== null) {
          await this.whenIdle();
          continue;
        }
        const job = this.#nextLater();
        if (!job) return;
        this.#fillStep = this.#render(job.page, job.width);
        const done = await this.#fillStep;
        this.#fillStep = null;
        if (this.#destroyed) return;
        if (!done) this.#put(job.page, { image: blank(job.width, this.aspect), width: job.width });
        this.onReady?.(job.page);
      }
    } finally {
      this.#filling = false;
    }
  }

  whenIdle(): Promise<void> {
    if (!this.#busy && this.#next() === null) return Promise.resolve();
    return new Promise((resolve) => this.#idleWaiters.push(resolve));
  }

  async pageSize(page: number): Promise<{ width: number; height: number } | null> {
    try {
      const viewport = (await this.#pages.getPage(page)).getViewport({ scale: 1 });
      return viewport.width > 0 ? { width: viewport.width, height: viewport.height } : null;
    } catch {
      return null;
    }
  }

  renderLarge(page: number, width: number, target: HTMLCanvasElement) {
    let task: RenderTask | null = null;
    let cancelled = false;
    const done = (async () => {
      let proxy: Awaited<ReturnType<Pages['getPage']>> | null = null;
      let canvas: HTMLCanvasElement | null = null;
      try {
        proxy = await this.#pages.getPage(page);
        if (cancelled || this.#destroyed) return false;
        const base = proxy.getViewport({ scale: 1 });
        const viewport = proxy.getViewport({ scale: width / base.width });
        canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        task = proxy.render({ canvas, viewport, background: '#fff' });
        this.#large.add(task);
        await task.promise;
        if (cancelled) return false;
        target.width = canvas.width;
        target.height = canvas.height;
        target.getContext('2d')?.drawImage(canvas, 0, 0);
        return true;
      } catch {
        return false;
      } finally {
        if (task) this.#large.delete(task);
        // Give the page's decoded images and the working canvas back.
        proxy?.cleanup();
        if (canvas) {
          canvas.width = 0;
          canvas.height = 0;
        }
      }
    })();
    return {
      done,
      cancel: () => {
        cancelled = true;
        task?.cancel();
      },
    };
  }

  destroy(): void {
    this.#destroyed = true;
    this.#kept?.release();
    this.#wanted = new Map();
    this.#later = new Map();
    for (const task of this.#large) task.cancel();
    for (const { image } of this.#cache.values()) {
      image.width = 0;
      image.height = 0;
    }
    this.#cache.clear();
    this.#provisional.clear();
    this.#pixels = 0;
    this.#settle();
  }

  /** The first wanted page whose cached preview is missing or too small. */
  #next(): { page: number; width: number } | null {
    for (const [page, wish] of this.#wanted) {
      const width = Math.max(1, Math.round(wish));
      const hit = this.#cache.get(page);
      // Only a preview of exactly the wanted width is shown pixel for pixel. A stretched one
      // is blurred, a squeezed one rough, so any other width is rendered anew; until then
      // the old preview stays on screen.
      if (!hit || this.#provisional.has(page) || Math.abs(hit.width - width) > 1) return { page, width };
    }
    return null;
  }

  async #pump(): Promise<void> {
    if (this.#busy || this.#destroyed) return;
    this.#busy = true;
    try {
      // A preview made ahead that is in the making is finished first, not rendered beside.
      if (this.#fillStep) await this.#fillStep;
      for (let job = this.#next(); job && !this.#destroyed; job = this.#next()) {
        const done = await this.#render(job.page, job.width);
        if (this.#destroyed) break;
        if (!done) {
          // Do not retry a failing page forever: remember an empty preview.
          this.#put(job.page, { image: blank(job.width, this.aspect), width: job.width });
        }
        if (!this.#destroyed) this.onReady?.(job.page);
      }
    } finally {
      this.#busy = false;
      this.#settle();
      if (this.#later.size > 0) void this.#fill();
    }
  }

  #settle(): void {
    if (this.#busy) return;
    const waiters = this.#idleWaiters;
    this.#idleWaiters = [];
    for (const resolve of waiters) resolve();
  }

  /** The preview kept for the same content, page and width: taken as it is, nothing rendered. */
  async #take(kept: Kept, at: KeptPage, page: number, width: number): Promise<boolean> {
    const blob = await kept.store.picture(at.key, 'preview', at.page, width, kept.variant);
    const image = blob ? await decodePicture(blob) : null;
    if (this.#destroyed) return true;
    if (!image || image.width !== width) return false;
    this.keptCount++;
    this.#put(page, { image, width });
    return true;
  }

  async #render(page: number, width: number): Promise<boolean> {
    const kept = this.#kept;
    const at = kept?.at(page) ?? null;
    if (kept && at && await this.#take(kept, at, page, width)) return true;
    try {
      const proxy = await this.#pages.getPage(page);
      const base = proxy.getViewport({ scale: 1 });
      const height = Math.max(1, Math.round((width * base.height) / base.width));
      // Small previews are rendered larger and scaled down. Drawn directly at a few pixels
      // per letter, text comes out with uneven spacing and broken shapes; scaled down from
      // a larger rendering it stays legible.
      const factor = oversampling(width);
      const viewport = proxy.getViewport({ scale: (width * factor) / base.width });
      const drawn = document.createElement('canvas');
      drawn.width = Math.max(1, Math.round(viewport.width));
      drawn.height = Math.max(1, Math.round(viewport.height));
      await proxy.render({ canvas: drawn, viewport, background: '#fff' }).promise;
      proxy.cleanup();
      if (this.#destroyed) return true;
      let image = drawn;
      if (factor > 1) {
        image = document.createElement('canvas');
        image.width = width;
        image.height = height;
        const treat = this.#enhance && enhanceStrength(width) > 0;
        const context = image.getContext('2d', { willReadFrequently: treat });
        if (context) {
          context.imageSmoothingEnabled = true;
          context.imageSmoothingQuality = 'high';
          context.drawImage(drawn, 0, 0, width, height);
          if (treat) {
            const pixels = context.getImageData(0, 0, width, height);
            pixels.data.set(enhance(pixels.data, width, height));
            context.putImageData(pixels, 0, 0);
          }
        }
        drawn.width = 0;
        drawn.height = 0;
      }
      this.renderedCount++;
      // Encoded from the canvas as it is: a preview that leaves the cache meanwhile is cleared
      // only once it is encoded.
      const encoded = kept && at
        ? encodePicture(image).then((blob) => blob && kept.store.putPicture(at.key, 'preview', at.page, image.width, kept.variant, blob))
        : Promise.resolve();
      if (!this.#put(page, { image, width: image.width }, false)) {
        void encoded.finally(() => {
          image.width = 0;
          image.height = 0;
        });
      }
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Puts a fresh rendering into the cache. In the place of a carried-over preview that looks
   * the same, the carried one stays, so that nothing on screen is drawn again; the fresh one
   * is then cleared, unless `clear` is false, and false is returned.
   */
  #put(page: number, thumbnail: Thumbnail, clear = true): boolean {
    if (this.#provisional.has(page)) {
      this.#provisional.delete(page);
      const old = this.#cache.get(page);
      if (old && looksSame(old.image, thumbnail.image)) {
        this.confirmedCount++;
        // Marked as recently used, as a new one would be.
        this.peek(page);
        if (clear) {
          thumbnail.image.width = 0;
          thumbnail.image.height = 0;
        }
        return false;
      }
      this.replacedCount++;
    }
    this.#store(page, thumbnail);
    return true;
  }

  #store(page: number, thumbnail: Thumbnail): void {
    const old = this.#cache.get(page);
    if (old) {
      this.#pixels -= old.image.width * old.image.height;
      this.#cache.delete(page);
    }
    this.#cache.set(page, thumbnail);
    this.#pixels += thumbnail.image.width * thumbnail.image.height;
    // Evict the least recently used previews that nobody wants right now.
    for (const [key, value] of this.#cache) {
      if (this.#pixels <= this.#maxPixels) break;
      if (key === page || this.#wanted.has(key)) continue;
      // (Previews made ahead are not protected: what is wanted now may push them out.)
      this.#pixels -= value.image.width * value.image.height;
      value.image.width = 0;
      value.image.height = 0;
      this.#cache.delete(key);
      this.#provisional.delete(key);
    }
  }

  /** Number of previews held; for tests. */
  get cachedCount(): number {
    return this.#cache.size;
  }

  get cachedPixels(): number {
    return this.#pixels;
  }
}

/**
 * How much larger than shown a preview is rendered before it is scaled down. Twice for
 * small previews, where it matters; not at all for large ones, where letters have enough
 * pixels and the cost would be high.
 */
/** The first deck page of the PDF with the most pages. */
function firstOfLargest(pages: Pages): number {
  const counts: number[] = [];
  for (let page = 0; page < pages.numPages; page++) {
    const { source } = pages.where(page);
    counts[source] = (counts[source] ?? 0) + 1;
  }
  const largest = counts.indexOf(Math.max(...counts.filter(Boolean)));
  return counts.slice(0, largest).reduce((sum, count) => sum + (count ?? 0), 0);
}

function oversampling(width: number): number {
  return width < 700 ? 2 : width < 1100 ? 1.5 : 1;
}

/** Share of the cache that previews made ahead may fill; the rest stays free for what is looked at. */
const AHEAD_SHARE = 0.9;

/** A break between two previews made ahead, so that typing, scrolling and reading text go first. */
function pause(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(() => resolve(), { timeout: 400 });
    else setTimeout(resolve, 40);
  });
}

/** True when two canvases hold the same picture, up to rounding noise. */
function looksSame(a: HTMLCanvasElement, b: HTMLCanvasElement): boolean {
  if (a.width !== b.width || a.height !== b.height || a.width === 0 || a.height === 0) return false;
  try {
    const one = a.getContext('2d')?.getImageData(0, 0, a.width, a.height);
    const two = b.getContext('2d')?.getImageData(0, 0, b.width, b.height);
    return !!one && !!two && samePixels(one.data, one.width, one.height, two.data, two.width, two.height);
  } catch {
    return false;
  }
}

function blank(width: number, aspect: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(width * aspect));
  return canvas;
}

/** About 190 MB of bitmaps on a desktop, a third of that on small devices. */
/** A phone, or a machine that says it has little memory: previews cost it more than they give. */
function smallDevice(): boolean {
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return (memory !== undefined && memory <= 4) || Math.min(screen.width, screen.height) < 600;
}

/**
 * Pixels the cache may hold. A screen with two device pixels per pixel needs four times the
 * pixels for the same cards; there the bound is higher, so that a long deck still fits at
 * the starting zoom (500 slides, measured). 72 million pixels are about 290 MB.
 */
function defaultMaxPixels(): number {
  if (smallDevice()) return 16_000_000;
  return (window.devicePixelRatio || 1) >= 1.5 ? 72_000_000 : 48_000_000;
}
