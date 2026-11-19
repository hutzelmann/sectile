import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist';

export interface Cover {
  /** The first page, `width` pixels wide. */
  canvas: HTMLCanvasElement;
  /** Number of pages of the PDF. */
  pages: number;
}

/**
 * Renders the first page of a PDF as its cover, for a list of PDFs. Asks the server only for
 * the parts of the file this needs (given range requests), not for the whole file.
 * Null when the PDF cannot be read. The worker and decoder files are taken from beside the
 * running script unless a worker is set already.
 */
export async function renderCover(url: string, width: number): Promise<Cover | null> {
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
    return { canvas, pages: doc.numPages };
  } catch {
    return null;
  } finally {
    await task.destroy().catch(() => {});
  }
}
