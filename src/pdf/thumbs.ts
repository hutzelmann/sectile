import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';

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
   */
  want(pages: ReadonlyMap<number, number>): void;
  /** Called whenever a wanted preview has become available. */
  onReady: ((page: number) => void) | null;
  /** Resolves when no preview is being rendered or waiting. */
  whenIdle(): Promise<void>;
  /** Renders one page large, outside the cache. The returned handle can be cancelled. */
  renderLarge(page: number, width: number, target: HTMLCanvasElement): { done: Promise<boolean>; cancel(): void };
  destroy(): void;
}

export interface PdfThumbnailOptions {
  /** Upper bound for the pixels held in the cache. */
  maxPixels?: number;
}

/** Renders previews with PDF.js, on demand, and keeps a bounded cache of them. */
export class PdfThumbnailSource implements ThumbnailSource {
  onReady: ((page: number) => void) | null = null;
  readonly aspect: number;

  #doc: PDFDocumentProxy;
  #cache = new Map<number, Thumbnail>();
  #pixels = 0;
  #maxPixels: number;
  #wanted: ReadonlyMap<number, number> = new Map();
  #busy = false;
  #destroyed = false;
  #idleWaiters: (() => void)[] = [];
  #large = new Set<RenderTask>();

  constructor(doc: PDFDocumentProxy, aspect: number, options: PdfThumbnailOptions = {}) {
    this.#doc = doc;
    this.aspect = aspect;
    this.#maxPixels = options.maxPixels ?? defaultMaxPixels();
  }

  /** Reads the aspect ratio of the first page and creates the source. */
  static async create(doc: PDFDocumentProxy, options?: PdfThumbnailOptions): Promise<PdfThumbnailSource> {
    let aspect = 9 / 16;
    try {
      const page = await doc.getPage(1);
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

  want(pages: ReadonlyMap<number, number>): void {
    this.#wanted = pages;
    void this.#pump();
  }

  whenIdle(): Promise<void> {
    if (!this.#busy && this.#next() === null) return Promise.resolve();
    return new Promise((resolve) => this.#idleWaiters.push(resolve));
  }

  renderLarge(page: number, width: number, target: HTMLCanvasElement) {
    let task: RenderTask | null = null;
    let cancelled = false;
    const done = (async () => {
      let proxy: Awaited<ReturnType<PDFDocumentProxy['getPage']>> | null = null;
      let canvas: HTMLCanvasElement | null = null;
      try {
        proxy = await this.#doc.getPage(page + 1);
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
    this.#wanted = new Map();
    for (const task of this.#large) task.cancel();
    for (const { image } of this.#cache.values()) {
      image.width = 0;
      image.height = 0;
    }
    this.#cache.clear();
    this.#pixels = 0;
    this.#settle();
  }

  /** The first wanted page whose cached preview is missing or too small. */
  #next(): { page: number; width: number } | null {
    for (const [page, wish] of this.#wanted) {
      const width = Math.max(1, Math.round(wish));
      const hit = this.#cache.get(page);
      if (!hit || hit.width < width * 0.8 || hit.width > width * 2.5 + 1) return { page, width };
    }
    return null;
  }

  async #pump(): Promise<void> {
    if (this.#busy || this.#destroyed) return;
    this.#busy = true;
    try {
      for (let job = this.#next(); job && !this.#destroyed; job = this.#next()) {
        const done = await this.#render(job.page, job.width);
        if (this.#destroyed) break;
        if (!done) {
          // Do not retry a failing page forever: remember an empty preview.
          this.#store(job.page, { image: blank(job.width, this.aspect), width: job.width });
        }
        if (!this.#destroyed) this.onReady?.(job.page);
      }
    } finally {
      this.#busy = false;
      this.#settle();
    }
  }

  #settle(): void {
    if (this.#busy) return;
    const waiters = this.#idleWaiters;
    this.#idleWaiters = [];
    for (const resolve of waiters) resolve();
  }

  async #render(page: number, width: number): Promise<boolean> {
    try {
      const proxy = await this.#doc.getPage(page + 1);
      const base = proxy.getViewport({ scale: 1 });
      const viewport = proxy.getViewport({ scale: width / base.width });
      const image = document.createElement('canvas');
      image.width = Math.max(1, Math.round(viewport.width));
      image.height = Math.max(1, Math.round(viewport.height));
      await proxy.render({ canvas: image, viewport, background: '#fff' }).promise;
      proxy.cleanup();
      if (this.#destroyed) return true;
      this.#store(page, { image, width: image.width });
      return true;
    } catch {
      return false;
    }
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
      this.#pixels -= value.image.width * value.image.height;
      value.image.width = 0;
      value.image.height = 0;
      this.#cache.delete(key);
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

function blank(width: number, aspect: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(width * aspect));
  return canvas;
}

/** About 190 MB of bitmaps on a desktop, a third of that on small devices. */
function defaultMaxPixels(): number {
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const small = (memory !== undefined && memory <= 4) || Math.min(screen.width, screen.height) < 600;
  return small ? 16_000_000 : 48_000_000;
}
