import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist';
import type { RawDocument } from '../core/model.js';
import { readTitles } from '../core/titles.js';
import { readRawDocument, type PdfDocumentLike } from './load.js';
import { extractPage, type PdfTextSource } from './text.js';
import { RenderStore, decodePicture, encodePicture } from './store.js';

export interface Cover {
  /** The first page, `width` pixels wide. */
  canvas: HTMLCanvasElement;
  /** Number of pages of the PDF; 0 for a cover taken from the store, which knows only the picture. */
  pages: number;
  /** True when the picture was taken from the store and not rendered. */
  kept: boolean;
  /** What a heading of the PDF is made of, where it was asked for and could be read. */
  heading?: CoverHeading;
}

/** The PDF's structure and the title read from its first page. */
export interface CoverHeading {
  raw: RawDocument;
  firstTitle: string | null;
  /** The lines of the first page, each with its size as a share of the page height: what a group of PDFs is named from. */
  lines: { text: string; size: number }[];
}

/** Why a PDF has no cover: it needs a password, it is damaged, or it cannot be read otherwise. */
export type CoverProblem = 'password' | 'damaged' | 'unreadable';

interface Probe {
  cover: Cover | null;
  problem: CoverProblem | null;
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
  return (await probeCover(url, width, key)).cover;
}

/** As {@link renderCover}, and with the reason when there is no cover. */
export async function probeCover(url: string, width: number, key?: string | null, { heading = false } = {}): Promise<Probe> {
  const store = key ? await RenderStore.open() : null;
  const variant = `c${COVER_VERSION}`;
  if (store && key) {
    // Marks the key as used, so that what is kept of PDFs on the list stays longest.
    store.use(key)();
    const blob = await store.picture(key, 'cover', 0, width, variant);
    const canvas = blob ? await decodePicture(blob) : null;
    if (canvas) return { cover: { canvas, pages: 0, kept: true }, problem: null };
  }
  const probe = await render(url, width, heading);
  const { cover } = probe;
  if (cover && store && key) {
    void encodePicture(cover.canvas).then((blob) => blob && store.putPicture(key, 'cover', 0, width, variant, blob));
  }
  return probe;
}

async function render(url: string, width: number, heading: boolean): Promise<Probe> {
  const base = import.meta.url;
  if (!GlobalWorkerOptions.workerSrc) GlobalWorkerOptions.workerSrc = new URL('pdf.worker.js', base).href;
  const task = getDocument({
    url: new URL(url, document.baseURI).href,
    wasmUrl: new URL('wasm/', base).href,
    standardFontDataUrl: new URL('standard_fonts/', base).href,
    iccUrl: new URL('iccs/', base).href,
    cMapUrl: new URL('cmaps/', base).href,
    cMapPacked: true,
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
    const read = heading ? await headingOf(doc as unknown as PdfDocumentLike & PdfTextSource) : undefined;
    return { cover: { canvas, pages: doc.numPages, kept: false, ...(read ? { heading: read } : {}) }, problem: null };
  } catch (error) {
    return { cover: null, problem: problemOf(error) };
  } finally {
    await task.destroy().catch(() => {});
  }
}

/** So many lines of a first page are kept: a title page holds fewer. */
const FIRST_LINES = 40;

/** A PDF whose structure cannot be read still has its cover. */
async function headingOf(doc: PdfDocumentLike & PdfTextSource): Promise<CoverHeading | undefined> {
  try {
    const raw = await readRawDocument(doc);
    const { head, lines } = await extractPage(doc, 0);
    return { raw, firstTitle: readTitles([head])[0].title, lines: lines.slice(0, FIRST_LINES).map(({ text, size }) => ({ text: text.slice(0, 160), size })) };
  } catch {
    return undefined;
  }
}

/** What an error of PDF.js says about the PDF, by the error's name. */
function problemOf(error: unknown): CoverProblem {
  const name = (error as { name?: string } | null)?.name;
  return name === 'PasswordException' ? 'password' : name === 'InvalidPDFException' ? 'damaged' : 'unreadable';
}
