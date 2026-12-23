/*
 * The PDF the element shows: loading it, what is known of it, what extensions see of it and
 * other PDFs opened beside it.
 */
import type { PropertyValues, ReactiveController } from 'lit';
import { GlobalWorkerOptions, getDocument, type PDFDocumentLoadingTask, type PDFDocumentProxy } from 'pdfjs-dist';
import {
  buildModel, outlinePrefix, resolveLeafMode, type DocumentModel, type LeafBookmarks, type RawDocument,
} from '../core/model.js';
import { SearchIndex } from '../core/search.js';
import type { PageFacts } from '../pdf/facts.js';
import { readSkeleton, resolveOutline, type PdfDocumentLike } from '../pdf/load.js';
import { PdfThumbnailSource, type ThumbnailSource } from '../pdf/thumbs.js';
import { OtherDecks, Reading, deckOf, keptUnder, type OtherDeck } from './deck.js';
import type { OutlineDetail, ReadyDetail } from './details.js';
import type { Deck, OpenedDeck } from './extension.js';
import { drawn, type ViewerParts } from './parts.js';
import { resolveAsset } from './util.js';

type Skeleton = Awaited<ReturnType<typeof readSkeleton>>;

/** Folder of the running script; the worker and decoder files lie beside it. */
function scriptBase(): string {
  return import.meta.url;
}

export class PdfDocument implements ReactiveController {
  readonly #parts: ViewerParts;
  readonly state: {
    status: 'idle' | 'loading' | 'ready' | 'error';
    error: string;
    loadProgress: number | null;
    /** Length of the PDF shown, in bytes, as the server reported it; null while unknown. */
    bytes: number | null;
    model: DocumentModel | null;
    /** Share of the outline whose targets are known, 0..1. Headings appear as it grows. */
    structure: number;
  };
  /** Counts the PDFs: what still works on an earlier one stops. */
  #loadId = 0;
  #task: PDFDocumentLoadingTask | null = null;
  #doc: PDFDocumentProxy | null = null;
  /** Where the PDF is loaded from: `src`, or the address last given to `reload()`. */
  #url: string | null = null;
  /** Absolute URL of the PDF that is shown. */
  #shownUrl = '';
  /** The PDF shown, as extensions see it, and its document. */
  #deck: Deck | null = null;
  #deckDoc: PDFDocumentProxy | null = null;
  #reading = new Reading();
  readonly #others = new OtherDecks();
  /** The PDF shown as it was read, with its own bookmarks; `own` is false while they are not looked up. */
  #raw: { raw: RawDocument; own: boolean } | null = null;

  constructor(parts: ViewerParts) {
    this.#parts = parts;
    this.state = drawn(parts, {
      status: 'idle' as 'idle' | 'loading' | 'ready' | 'error', error: '', loadProgress: null as number | null,
      bytes: null as number | null, model: null as DocumentModel | null, structure: 1,
    });
    parts.host.addController(this);
  }

  hostConnected(): void {
    // Read again what disconnecting let go of, when the element is moved or re-added.
    if (this.#parts.host.hasUpdated) void this.load();
  }

  hostDisconnected(): void {
    this.#parts.opening.state.position = null;
    this.#unload();
    this.#parts.reload.cancel();
    this.#others.drop();
  }

  get model(): DocumentModel | null {
    return this.state.model;
  }

  get status(): string {
    return this.state.status;
  }

  get bytes(): number | null {
    return this.state.bytes;
  }

  get structure(): number {
    return this.state.structure;
  }

  get doc(): PDFDocumentProxy | null {
    return this.#doc;
  }

  /** What is read of the pages of the PDF shown; null before. */
  get facts(): PageFacts | null {
    return this.#parts.text.facts;
  }

  /** True while another PDF is read to be compared with. */
  get comparing(): boolean {
    return this.#others.busy;
  }

  get loadId(): number {
    return this.#loadId;
  }

  get url(): string | null {
    return this.#url;
  }

  /** The PDF shown as read, with its own bookmarks; null before. */
  get raw(): RawDocument | null {
    return this.#raw?.raw ?? null;
  }

  /** A new version of the PDF was read. */
  takeRaw(raw: RawDocument): void {
    this.#raw = { raw, own: true };
  }

  get deck(): Deck | null {
    return this.#deck;
  }

  /** The texts of the PDF shown, for whoever waits for them. */
  get reading(): Reading {
    return this.#reading;
  }

  /** How much of its pages was read and kept; see the element's `readings`. */
  get readings(): { read: number; kept: number; pictures: number; keptPictures: number } {
    const all = [this.facts, ...this.#others.facts()].filter((facts): facts is PageFacts => !!facts);
    const sum = (pick: (facts: PageFacts) => number) => all.reduce((total, facts) => total + pick(facts), 0);
    return { read: sum((f) => f.read), kept: sum((f) => f.kept), pictures: sum((f) => f.rendered), keptPictures: sum((f) => f.keptPictures) };
  }

  /** Takes over `src` and what else changes how the PDF is read. */
  update(changed: PropertyValues): void {
    if (changed.has('src')) this.#parts.missing.drop();
    if (changed.has('src')) this.#url = this.#parts.host.src;
    if (changed.has('src') || changed.has('workerSrc') || (changed.has('plainPreviews') && this.#doc)) void this.load();
    if (!this.#doc || changed.has('src')) return;
    if ((['leafBookmarks', 'structure'] as const).some((name) => changed.has(name))) void this.load();
    else if (changed.has('outline')) this.#outlineChanged();
  }

  /**
   * Another outline for the PDF shown: the model is built anew in place, so that the reader
   * keeps their place. Where the headings are still on their way, or the PDF's own were never
   * looked up and are wanted now, it loads again.
   */
  #outlineChanged(): void {
    const { outline, leafBookmarks, structure } = this.#parts.host;
    if (this.state.status !== 'ready' || this.state.structure < 1 || !this.#raw || !(outline || this.#raw.own)) {
      void this.load();
      return;
    }
    const raw = { ...this.#raw.raw, outline: outline ?? this.#raw.raw.outline };
    const mode = resolveLeafMode(raw, this.state.model!.frames.length, leafBookmarks);
    this.#parts.reload.remodel(buildModel(raw, { leafBookmarks: mode, structure }));
    // The new model reaches the element's properties with the next update.
    queueMicrotask(() => this.#sayOutline());
  }

  #sayOutline(): void {
    this.#parts.host.dispatchEvent(new CustomEvent<OutlineDetail>('outlinechange', {
      detail: { given: this.#parts.host.outline !== null }, bubbles: true, composed: true,
    }));
  }

  /** See the element's `reload`. */
  async reload(url?: string): Promise<boolean> {
    if (url !== undefined) this.#url = url;
    if (!this.#url || !this.#parts.host.isConnected) return false;
    if (!this.state.model || !this.#doc || this.state.status !== 'ready' || this.state.structure < 1) {
      // Nothing complete to keep: load as on the first time.
      await this.load();
      return this.status === 'ready';
    }
    return this.#parts.reload.run();
  }

  setModel(model: DocumentModel): void {
    this.state.model = model;
    this.#tellExtensions(model);
  }

  /** Gives the extensions the PDF shown now, with this model; null when none is. */
  #tellExtensions(model: DocumentModel | null): void {
    const was = this.#deck;
    const doc = model ? this.#doc : null;
    if (doc !== this.#deckDoc) this.#reading = new Reading();
    this.#deckDoc = doc;
    this.#deck = model && doc ? deckOf({
      url: this.#shownUrl, model, doc, thumbs: this.#parts.previews.source!, reading: this.#reading,
      facts: () => (this.#doc === doc ? this.facts : null),
    }) : null;
    if (was || this.#deck) this.#parts.extensions.document(this.#deck, was);
  }

  #unload(): void {
    this.#loadId++;
    this.#tellExtensions(null);
    this.#parts.text.close();
    this.#parts.previews.drop();
    this.#parts.search.drop();
    this.#doc = null;
    this.#raw = null;
    const task = this.#task;
    this.#task = null;
    if (task) void task.destroy().catch(() => {});
  }

  /** Lets go of the PDF shown and of all that was set up for it. */
  #clear(): void {
    this.#unload();
    const parts = this.#parts;
    this.state.model = null;
    parts.search.reset();
    parts.missing.reset();
    parts.tags.reset();
    parts.opening.state.position = null;
    parts.navigate.unmark();
    parts.folds.reset();
    parts.scroll.reset();
    parts.selection.reset();
    this.state.structure = 1;
    parts.view.drop();
    parts.text.reset();
    parts.reload.cancel();
    this.#others.drop();
  }

  async load(): Promise<void> {
    this.#clear();
    const id = this.#loadId;
    const url = this.#url;
    if (!url) {
      this.state.status = 'idle';
      return;
    }
    this.state.status = 'loading';
    this.state.loadProgress = null;
    this.state.bytes = null;
    try {
      await this.#read(id, url);
    } catch (error) {
      if (id !== this.#loadId) return;
      this.#unload();
      this.state.model = null;
      this.state.status = 'error';
      this.state.error = error instanceof Error ? error.message : String(error);
    }
  }

  /** Starts to load the PDF, and follows how far the download is. */
  #download(id: number, url: string): PDFDocumentLoadingTask {
    const task = getDocument(this.params(url));
    this.#task = task;
    task.onProgress = ({ loaded, total }: { loaded: number; total: number }) => {
      // After a reload the PDF shown is another one; this task only finishes its download.
      if (id !== this.#loadId || this.#task !== task || !(total > 0)) return;
      this.state.loadProgress = Math.min(1, loaded / total);
      this.state.bytes = total;
    };
    return task;
  }

  /** Reads the PDF and shows its slides as they become known; stops once another is wanted. */
  async #read(id: number, url: string): Promise<void> {
    const { host, scroll, address, text } = this.#parts;
    const doc = await this.#download(id, url).promise;
    if (id !== this.#loadId) return;
    const pdf = doc as unknown as PdfDocumentLike;
    const read = await readSkeleton(pdf);
    const thumbs = await PdfThumbnailSource.create(doc, { enhance: !host.plainPreviews, kept: await keptUnder(host.cacheKey) });
    if (id !== this.#loadId) {
      thumbs.destroy();
      return;
    }
    this.#take(doc, thumbs, url);
    // A given outline takes the place of the bookmarks, whose targets are then not looked up.
    const found = host.outline ? { raw: { ...read.raw, outline: host.outline }, skeleton: { items: [], flat: [] } } : read;
    this.#raw = { raw: read.raw, own: !host.outline };

    // Slides first: frames need only the page labels. The headings follow as the targets
    // of the bookmarks become known, which in a large file takes most of the download.
    const { raw, skeleton } = found;
    const frameCount = buildModel({ ...raw, outline: [] }, { structure: host.structure }).frames.length;
    const leafBookmarks = resolveLeafMode(raw, frameCount, host.leafBookmarks);
    const total = skeleton.flat.length;
    // A place set before the slides were known holds while the headings push in: each
    // version of the grid is scrolled there anew, not to where the last one stood.
    scroll.startHold();
    const show = (resolved: number) => this.#show(found, leafBookmarks, resolved);
    show(0);
    this.state.status = 'ready';
    this.#announce('loaded', { title: raw.title, frames: frameCount, pages: raw.numPages, model: this.state.model! });
    if (host.deepLinks) address.apply();

    await this.#resolveHeadings(id, pdf, skeleton, show);
    if (id !== this.#loadId) return;
    show(total);
    scroll.endHold();
    const model = this.state.model!;
    this.#announce('ready', { title: model.title, frames: model.frames.length, pages: model.numPages, model });
    if (host.outline) this.#sayOutline();
    void text.read(id, doc, model);
  }

  /** Shows the slides with the headings whose targets are known by now. */
  #show({ raw, skeleton }: Skeleton, leafBookmarks: Exclude<LeafBookmarks, 'auto'>, resolved: number): void {
    const { host, scroll, view, folds, previews, search } = this.#parts;
    const total = skeleton.flat.length;
    const outline = resolved >= total ? raw.outline : outlinePrefix(raw.outline, resolved);
    const model = buildModel({ ...raw, outline }, { leafBookmarks, structure: host.structure });
    scroll.keepThrough(model);
    this.setModel(model);
    view.adopt(model);
    folds.adopt(model);
    previews.forgetCovers();
    search.use(new SearchIndex(model));
    this.state.structure = total === 0 ? 1 : resolved / total;
    if (search.query.trim() !== '') search.run();
  }

  /** Looks up where the bookmarks lead, showing the headings now and then meanwhile. */
  async #resolveHeadings(
    id: number, pdf: PdfDocumentLike, skeleton: Skeleton['skeleton'], show: (resolved: number) => void,
  ): Promise<void> {
    const total = skeleton.flat.length;
    let shownAt = performance.now();
    await resolveOutline(pdf, skeleton, (resolved) => {
      if (id !== this.#loadId || resolved >= total) return;
      const now = performance.now();
      if (now - shownAt < 300) return;
      shownAt = now;
      show(resolved);
    }, () => id !== this.#loadId);
  }

  #announce(name: 'loaded' | 'ready', detail: ReadyDetail): void {
    this.#parts.host.dispatchEvent(new CustomEvent<ReadyDetail>(name, { detail, bubbles: true, composed: true }));
  }

  /** Makes a PDF that was read the one shown. */
  #take(doc: PDFDocumentProxy, thumbs: PdfThumbnailSource, url: string): void {
    this.#doc = doc;
    this.#parts.previews.adopt(thumbs);
    this.#shownUrl = this.#resolve(url);
  }

  /**
   * Puts a PDF in the place of the one shown, which is kept for a comparison: the host may
   * ask for it next. Returns the number of the new one.
   */
  replace(task: PDFDocumentLoadingTask, doc: PDFDocumentProxy, thumbs: PdfThumbnailSource, url: string): number {
    const old = this.state.model!;
    this.#parts.previews.drop();
    const read = this.#parts.text.handOver();
    const spare: OtherDeck | null = this.#task && this.#doc ? {
      url: this.#shownUrl, task: this.#task, doc: this.#doc, model: old, ...read,
    } : null;
    this.#others.keep(spare);
    if (!spare) read.facts?.close();

    const id = ++this.#loadId;
    this.#task = task;
    this.#take(doc, thumbs, url);
    return id;
  }

  /** Lets go of the version shown before, if nobody asked for it. */
  dropSpare(): void {
    this.#others.drop();
  }

  /** What PDF.js needs to load a PDF from this address. */
  params(url: string) {
    const base = scriptBase();
    const { workerSrc } = this.#parts.host;
    if (workerSrc) GlobalWorkerOptions.workerSrc = workerSrc;
    else if (!GlobalWorkerOptions.workerSrc) GlobalWorkerOptions.workerSrc = resolveAsset(base, 'pdf.worker.js');
    return {
      url: this.#resolve(url),
      wasmUrl: resolveAsset(base, 'wasm/'),
      standardFontDataUrl: resolveAsset(base, 'standard_fonts/'),
      iccUrl: resolveAsset(base, 'iccs/'),
      // 64 KiB ranges. Measured through Moodle on a slow line: larger ranges fetch much that
      // the running download delivers anyway and delay the headings.
      rangeChunkSize: 65536,
    };
  }

  #resolve(url: string): string {
    return new URL(url, document.baseURI).href;
  }

  openDeck(url: string, cacheKey: string | null): Promise<OpenedDeck> {
    const address = this.#resolve(url);
    return this.#others.open({
      url: address,
      cacheKey,
      params: this.params(address),
      settings: { leafBookmarks: this.state.model?.leafBookmarks, structure: this.#parts.host.structure },
      idle: () => this.#parts.previews.source?.whenIdle() ?? Promise.resolve(),
    });
  }

  /** The small pictures of an opened deck, for the lightbox. */
  readonly pictureOf = (deck: Deck): ThumbnailSource | null => this.#others.thumbsOf(deck);
}
