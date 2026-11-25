import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist';
import { RenderStore, decodePicture, encodePicture } from './store.js';

export interface Cover {
  /** The first page, `width` pixels wide. */
  canvas: HTMLCanvasElement;
  /** Number of pages of the PDF; 0 for a cover taken from the store, which knows only the picture. */
  pages: number;
  /** True when the picture was taken from the store and not rendered. */
  kept: boolean;
}

/** Version of the code that draws covers; bump it with any change to how a cover looks. */
const COVER_VERSION = 1;

/**
 * Renders the first page of a PDF as its cover, for a list of PDFs. Asks the server only for
 * the parts of the file this needs (given range requests), not for the whole file.
 * Null when the PDF cannot be read. The worker and decoder files are taken from beside the
 * running script unless a worker is set already. With a `key` that names the PDF's content,
 * a cover kept under it is taken as it is, and a rendered one is kept.
 */
export async function renderCover(url: string, width: number, key?: string | null): Promise<Cover | null> {
  const store = key ? await RenderStore.open() : null;
  const variant = `c${COVER_VERSION}`;
  if (store && key) {
    // Marks the key as used, so that what is kept of PDFs on the list stays longest.
    store.use(key)();
    const blob = await store.picture(key, 'cover', 0, width, variant);
    const canvas = blob ? await decodePicture(blob) : null;
    if (canvas) return { canvas, pages: 0, kept: true };
  }
  const cover = await render(url, width);
  if (cover && store && key) {
    void encodePicture(cover.canvas).then((blob) => blob && store.putPicture(key, 'cover', 0, width, variant, blob));
  }
  return cover;
}

async function render(url: string, width: number): Promise<Cover | null> {
  const base = import.meta.url;
  if (!GlobalWorkerOptions.workerSrc) GlobalWorkerOptions.workerSrc = new URL('pdf.worker.js', base).href;
  const task = getDocument({
    url: new URL(url, document.baseURI).href,
    wasmUrl: new URL('wasm/', base).href,
    standardFontDataUrl: new URL('standard_fonts/', base).href,
    iccUrl: new URL('iccs/', base).href,
    rangeChunkSize: 65536,
    // Only what the first page needs; the rest of a large file stays on the server.
    disableAutoFetch: true,
    disableStream: true,
  });
  try {
    const doc = await task.promise;
    const page = await doc.getPage(1);
    const plain = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: width / plain.width });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    await page.render({ canvas, viewport, background: '#fff' }).promise;
    return { canvas, pages: doc.numPages, kept: false };
  } catch {
    return null;
  } finally {
    await task.destroy().catch(() => {});
  }
}
