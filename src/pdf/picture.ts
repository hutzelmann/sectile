import type { PDFDocumentProxy } from 'pdfjs-dist';
import { pictureSignature } from '../core/pixels.js';

/** Width in pixels of the small rendering a picture signature is taken from. */
export const PICTURE_WIDTH = 64;

/**
 * Renders a page (0-based index) very small and reduces it to a picture signature, to tell
 * whether two versions of a slide look alike. Needs a DOM; returns null when the page
 * cannot be rendered.
 */
export async function renderPictureSignature(
  doc: PDFDocumentProxy, pageIndex: number, width: number = PICTURE_WIDTH,
): Promise<Uint8Array | null> {
  const canvas = document.createElement('canvas');
  try {
    const page = await doc.getPage(pageIndex + 1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: width / base.width });
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    await page.render({ canvas, viewport, background: '#fff' }).promise;
    page.cleanup();
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    return pictureSignature(pixels.data, canvas.width, canvas.height);
  } catch {
    return null;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
