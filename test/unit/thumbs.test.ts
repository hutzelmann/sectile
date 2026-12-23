import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { joinPages } from '../../src/pdf/joined.js';
import type { RenderStore } from '../../src/pdf/store.js';
import { PdfThumbnailSource } from '../../src/pdf/thumbs.js';

/** A document whose pages are as high as wide times `aspect` and render at once. */
const fake = (numPages: number, aspect: number) => ({
  numPages,
  getPage: () => Promise.resolve({
    getViewport: ({ scale }: { scale: number }) => ({ width: 100 * scale, height: 100 * aspect * scale }),
    render: () => ({ promise: Promise.resolve() }),
    cleanup: () => {},
  }),
}) as unknown as PDFDocumentProxy;

describe('previews of joined pages', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('takes the shape of the PDF with the most pages', async () => {
    const source = await PdfThumbnailSource.create(joinPages([fake(1, 0.75), fake(3, 0.5), fake(2, 1)]), { maxPixels: 1, ahead: false });
    expect(source.aspect).toBe(0.5);
  });

  it('keeps a preview under the key of its PDF and the page within it', async () => {
    vi.stubGlobal('document', {
      createElement: () => ({ width: 0, height: 0, toBlob: (done: (blob: Blob) => void) => done(new Blob()) }),
    });
    const store = { use: vi.fn(() => () => {}), picture: vi.fn(() => Promise.resolve(null)), putPicture: vi.fn(() => Promise.resolve()) };
    const kept = { store: store as unknown as RenderStore, key: (page: number) => (page < 3 ? { key: 'first', page } : { key: 'second', page: page - 3 }) };
    const source = await PdfThumbnailSource.create(joinPages([fake(3, 0.5), fake(2, 0.5)]), { maxPixels: 1e8, ahead: false, kept });
    expect(store.use).not.toHaveBeenCalled();
    source.want(new Map([[3, 2000]]));
    await source.whenIdle();
    await vi.waitFor(() => expect(store.putPicture).toHaveBeenCalled());
    expect(store.picture).toHaveBeenCalledWith('second', 'preview', 0, 2000, expect.any(String));
    expect(store.putPicture).toHaveBeenCalledWith('second', 'preview', 0, 2000, expect.any(String), expect.any(Blob));
    expect(store.use.mock.calls).toEqual([['second']]);
    source.destroy();
  });
});
