import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { PageLines } from '../core/titles.js';
import { extractPageLinks, type PdfLinkSource } from './links.js';
import { renderPictureSignature } from './picture.js';
import { RenderStore, type KeptFacts } from './store.js';
import { combineFrameText, extractPage } from './text.js';

/** How often a pass writes what it has read so far. */
const WRITE_MS = 2000;

/**
 * What is read from the pages of one PDF, per page: text with the lines its title is read
 * from, links and a small picture signature. Taken from the store where kept under the PDF's key, else read from the PDF and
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
    return new PageFacts(store, key ?? null, facts ?? { texts: [], heads: [], links: [], pictures: [] });
  }

  /** The facts of a deck of several PDFs, one key each, asked for by deck page. */
  static async openAll(keys: readonly (string | null | undefined)[], where: Where): Promise<DeckFacts> {
    return new DeckFacts(await Promise.all(keys.map((key) => PageFacts.open(key))), where);
  }

  /** True when the text and the lines of all these pages are known without reading. */
  knows(pages: readonly number[]): boolean {
    return pages.every((page) => this.#known(page) !== null);
  }

  async pageText(doc: PDFDocumentProxy, page: number): Promise<string> {
    const known = this.#known(page);
    if (known) this.kept++;
    return (known ?? await this.#readPage(doc, page)).text;
  }

  /** The lines of a page that its title is read from; known with its text, from the same reading. */
  async pageHead(doc: PDFDocumentProxy, page: number): Promise<PageLines> {
    return (this.#known(page) ?? await this.#readPage(doc, page)).head;
  }

  /** The lines of a frame: those of its last step, the fully built slide. */
  frameHead(doc: PDFDocumentProxy, pages: readonly number[]): Promise<PageLines> {
    return this.pageHead(doc, pages[pages.length - 1]);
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
    const { texts, heads, links, pictures } = this.#facts;
    void this.#store.putFacts(this.#key, { texts: [...texts], heads: [...heads], links: [...links], pictures: [...pictures] });
  }

  /** Writes what is left and lets the key go from the keys in use. */
  close(): void {
    this.flush();
    this.#release();
  }

  #known(page: number): { text: string; head: PageLines } | null {
    const text = this.#facts.texts[page];
    const head = this.#facts.heads[page];
    return typeof text === 'string' && head ? { text, head } : null;
  }

  /** A page that cannot be read throws; nothing is kept for it. */
  async #readPage(doc: PDFDocumentProxy, page: number): Promise<{ text: string; head: PageLines }> {
    const read = await extractPage(doc, page);
    this.#facts.texts[page] = read.text;
    this.#facts.heads[page] = read.head;
    this.read++;
    this.#changed();
    return read;
  }

  #changed(): void {
    this.#dirty = true;
    if (performance.now() - this.#written > WRITE_MS) this.flush();
  }
}

/** The PDF of a deck page and the page within it, as `Pages.where`. */
type Where = (page: number) => { source: number; page: number };

/**
 * The facts of several PDFs, each kept under its own key and by the pages within it. It has
 * the methods of {@link PageFacts}, taking deck pages and the documents of all PDFs.
 */
export class DeckFacts {
  #parts: readonly PageFacts[];
  #where: Where;
  /** Named destinations are looked up per PDF: two PDFs may use one name for two pages. */
  #destinations = new WeakMap<Map<string, number | null>, Map<string, number | null>[]>();

  constructor(parts: readonly PageFacts[], where: Where) {
    this.#parts = parts;
    this.#where = where;
  }

  /** The facts of the only PDF, for who holds on to that one alone; null with several. */
  get only(): PageFacts | null { return this.#parts.length === 1 ? this.#parts[0] : null; }
  get read(): number { return this.#sum('read'); }
  get kept(): number { return this.#sum('kept'); }
  get rendered(): number { return this.#sum('rendered'); }
  get keptPictures(): number { return this.#sum('keptPictures'); }

  knows(pages: readonly number[]): boolean {
    return pages.every((page) => {
      const at = this.#where(page);
      return this.#parts[at.source].knows([at.page]);
    });
  }

  pageText(docs: readonly PDFDocumentProxy[], page: number): Promise<string> {
    const at = this.#where(page);
    return this.#parts[at.source].pageText(docs[at.source], at.page);
  }

  pageHead(docs: readonly PDFDocumentProxy[], page: number): Promise<PageLines> {
    const at = this.#where(page);
    return this.#parts[at.source].pageHead(docs[at.source], at.page);
  }

  /** The pages of a frame are pages of one PDF. */
  frameText(docs: readonly PDFDocumentProxy[], pages: readonly number[]): Promise<string> {
    const { source } = this.#where(pages[0]);
    return this.#parts[source].frameText(docs[source], pages.map((page) => this.#where(page).page));
  }

  frameHead(docs: readonly PDFDocumentProxy[], pages: readonly number[]): Promise<PageLines> {
    return this.pageHead(docs, pages[pages.length - 1]);
  }

  /** The deck pages a page links to, all in its own PDF. */
  async pageLinks(docs: readonly PDFDocumentProxy[], page: number, cache: Map<string, number | null>): Promise<number[]> {
    const at = this.#where(page);
    let caches = this.#destinations.get(cache);
    if (!caches) this.#destinations.set(cache, (caches = this.#parts.map(() => new Map())));
    const targets = await this.#parts[at.source].pageLinks(docs[at.source], at.page, caches[at.source]);
    return targets.map((target) => target + page - at.page);
  }

  picture(docs: readonly PDFDocumentProxy[], page: number): Promise<Uint8Array | null> {
    const at = this.#where(page);
    return this.#parts[at.source].picture(docs[at.source], at.page);
  }

  flush(): void {
    for (const part of this.#parts) part.flush();
  }

  close(): void {
    for (const part of this.#parts) part.close();
  }

  #sum(count: 'read' | 'kept' | 'rendered' | 'keptPictures'): number {
    return this.#parts.reduce((sum, part) => sum + part[count], 0);
  }
}
