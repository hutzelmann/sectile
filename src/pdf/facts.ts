import type { PDFDocumentProxy } from 'pdfjs-dist';
import { extractPageLinks, type PdfLinkSource } from './links.js';
import { renderPictureSignature } from './picture.js';
import { RenderStore, type KeptFacts } from './store.js';
import { combineFrameText, extractPageText } from './text.js';

/** How often a pass writes what it has read so far. */
const WRITE_MS = 2000;

/**
 * What is read from the pages of one PDF, per page: text, links and a small picture
 * signature. Taken from the store where kept under the PDF's key, else read from the PDF and
 * added. Without a key or a store it only reads.
 */
export class PageFacts {
  /** Pages whose text was read from the PDF, and pages whose text came from the store. */
  read = 0;
  kept = 0;
  /** Picture signatures rendered, and taken from the store. */
  rendered = 0;
  keptPictures = 0;

  #store: RenderStore | null;
  #key: string | null;
  #facts: KeptFacts;
  #dirty = false;
  #written = 0;
  #release: () => void;

  private constructor(store: RenderStore | null, key: string | null, facts: KeptFacts) {
    this.#store = store;
    this.#key = key;
    this.#facts = facts;
    this.#release = store && key ? store.use(key) : () => {};
  }

  /** The facts kept under `key`, ready to be completed; empty without a key or store. */
  static async open(key: string | null | undefined): Promise<PageFacts> {
    const store = key ? await RenderStore.open() : null;
    const facts = store && key ? await store.facts(key) : null;
    return new PageFacts(store, key ?? null, facts ?? { texts: [], links: [], pictures: [] });
  }

  /** True when the text of all these pages is known without reading. */
  knows(pages: readonly number[]): boolean {
    return pages.every((page) => typeof this.#facts.texts[page] === 'string');
  }

  async pageText(doc: PDFDocumentProxy, page: number): Promise<string> {
    const known = this.#facts.texts[page];
    if (typeof known === 'string') {
      this.kept++;
      return known;
    }
    // A page whose text cannot be read throws; nothing is kept for it.
    const text = await extractPageText(doc, page);
    this.#facts.texts[page] = text;
    this.read++;
    this.#changed();
    return text;
  }

  /** Text of a frame: its steps combined, as `extractFrameText` does. */
  async frameText(doc: PDFDocumentProxy, pages: readonly number[]): Promise<string> {
    const texts: string[] = [];
    for (const page of pages) texts.push(await this.pageText(doc, page));
    return combineFrameText(texts);
  }

  async pageLinks(doc: PDFDocumentProxy, page: number, cache: Map<string, number | null>): Promise<number[]> {
    const known = this.#facts.links[page];
    if (Array.isArray(known)) return known;
    const links = await extractPageLinks(doc as unknown as PdfLinkSource, page, cache);
    this.#facts.links[page] = links;
    this.#changed();
    return links;
  }

  /** The picture signature of a page; null when it cannot be rendered, which is kept too. */
  async picture(doc: PDFDocumentProxy, page: number): Promise<Uint8Array | null> {
    const known = this.#facts.pictures[page];
    if (known !== undefined) {
      this.keptPictures++;
      return known;
    }
    const signature = await renderPictureSignature(doc, page);
    this.#facts.pictures[page] = signature;
    this.rendered++;
    this.#changed();
    return signature;
  }

  /** Writes what was added since the last write. */
  flush(): void {
    if (!this.#dirty || !this.#store || !this.#key) return;
    this.#dirty = false;
    this.#written = performance.now();
    const { texts, links, pictures } = this.#facts;
    void this.#store.putFacts(this.#key, { texts: [...texts], links: [...links], pictures: [...pictures] });
  }

  /** Writes what is left and lets the key go from the keys in use. */
  close(): void {
    this.flush();
    this.#release();
  }

  #changed(): void {
    this.#dirty = true;
    if (performance.now() - this.#written > WRITE_MS) this.flush();
  }
}
