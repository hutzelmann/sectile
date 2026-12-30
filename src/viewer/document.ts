/*
 * The PDF the element shows: loading it, what is known of it, what extensions see of it and
 * other PDFs opened beside it.
 */
import type { PropertyValues, ReactiveController } from 'lit';
import { getDocument, type PDFDocumentLoadingTask, type PDFDocumentProxy } from 'pdfjs-dist';
import {
  buildDeckModel, buildModel, outlinePrefix, resolveLeafMode, type DocumentModel, type LeafBookmarks, type ModelSettings, type RawDocument,
} from '../core/model.js';
import { SearchIndex } from '../core/search.js';
import type { DeckFacts, PageFacts } from '../pdf/facts.js';
import { joinPages, type Pages } from '../pdf/joined.js';
import { openSources, type OpeningSources } from '../pdf/open.js';
import { renderPictureSignature } from '../pdf/picture.js';
import { readSkeleton, resolveOutline, type PdfDocumentLike } from '../pdf/load.js';
import type { PdfTextSource } from '../pdf/text.js';
import { PdfThumbnailSource, type ThumbnailSource } from '../pdf/thumbs.js';
import { OtherDecks, Reading, deckOf, keptUnder, type OtherDeck } from './deck.js';
import type { OutlineDetail, ReadyDetail, SourceInput } from './details.js';
import type { PageTag } from '../core/pagetags.js';
import type { Deck, OpenedDeck, ViewerContext } from './extension.js';
import { drawn, type ViewerParts } from './parts.js';
import { loadParams } from './pdfjs.js';
import { GIVEN, inputOf, keptFor, listed, loadedFrom, modelOfOne, readSource, retold, withFirstTitles, withOutline, type Input, type ReadPdf } from './sources.js';
import { fileNameOf } from './util.js';

type Skeleton = Awaited<ReturnType<typeof readSkeleton>>;
const anyOf = (changed: PropertyValues, ...names: string[]): boolean => names.some((name) => changed.has(name));

export class PdfDocument implements ReactiveController {
  readonly #parts: ViewerParts;
  readonly state: {
    status: 'idle' | 'loading' | 'ready' | 'error';
    error: string;
    loadProgress: number | null;
    /** How many of several PDFs are open while they load; null for one. */
    opening: { open: number; total: number } | null;
    /** Length of the PDF shown, in bytes, as the server reported it; null while unknown. */
    bytes: number | null;
    model: DocumentModel | null;
    /** Share of the outline whose targets are known, 0..1. Headings appear as it grows. */
    structure: number;
  };
  /** Counts the PDFs: what still works on an earlier one stops. */
  #loadId = 0;
  #task: PDFDocumentLoadingTask | null = null;
  /** The pages of the PDF shown; null without one. */
  #pages: Pages | null = null;
  #opening: OpeningSources | null = null;
  /** What `sources` listed when the PDFs shown were taken from it; empty for `src`. */
  #listed = '';
  /** The PDFs of a list that are shown, without those that could not be opened. */
  #inputs: Input[] = [];
  /** Of several PDFs, what was read of each, and the title of the whole that their model has. */
  #perPdf: ReadPdf[] = [];
  #titled: string | null = null;
  /** Where the PDF is loaded from: `src`, or the address last given to `reload()`. */
  #url: string | null = null;
  /** Absolute URLs of the PDFs that are shown, in order. */
  #shownUrls: string[] = [];
  /** The PDF shown, as extensions see it, and its document. */
  #deck: Deck | null = null;
  #deckPages: Pages | null = null;
  #reading = new Reading();
  readonly #others = new OtherDecks();
  /** The PDF shown as it was read, with its own bookmarks; `own` is false while they are not looked up. */
  #raw: { raw: RawDocument; own: boolean } | null = null;

  constructor(parts: ViewerParts) {
    this.#parts = parts;
    this.state = drawn(parts, {
      status: 'idle' as 'idle' | 'loading' | 'ready' | 'error', error: '', loadProgress: null as number | null,
      opening: null as { open: number; total: number } | null,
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

  get pages(): Pages | null {
    return this.#pages;
  }

  /** The key each PDF shown keeps under, in order. */
  get cacheKeys(): (string | null)[] {
    return this.#listed ? this.#inputs.map((input) => input.cacheKey) : [this.#parts.host.cacheKey];
  }

  /** The list of PDFs given, when it holds more than one. */
  get #several(): readonly SourceInput[] | null {
    const { sources } = this.#parts.host;
    return sources && sources.length > 1 ? sources : null;
  }

  /** What can be downloaded: the PDF, or each of several as it is. */
  get files(): { url: string; name: string }[] {
    if (this.#listed) return this.#inputs.map(({ name }, i) => ({ url: this.#shownUrls[i], name }));
    const { src, fileName } = this.#parts.host;
    return src ? [{ url: src, name: fileName ?? '' }] : [];
  }

  /** What the PDF shown is called where it has no title. */
  get name(): string {
    const { fileName, src, sources } = this.#parts.host;
    if (this.#several) return `${this.#several.length} PDFs`;
    return fileName ?? (sources?.length ? inputOf(sources[0]).name : fileNameOf(src));
  }

  /** The picture signature of a deck page of the PDF shown, kept where there is a key. */
  async picture(page: number): Promise<Uint8Array | null> {
    const pages = this.#pages!;
    if (this.facts) return this.facts.picture(pages.docs, page);
    const at = pages.where(page);
    return renderPictureSignature(pages.docs[at.source], at.page);
  }

  /** What is read of the pages of the PDF shown; null before. */
  get facts(): DeckFacts | null {
    return this.#parts.text.facts;
  }

  /** True while the text of another PDF, opened by an extension, is read. */
  get readingOther(): boolean {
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
    const all = [this.facts, ...this.#others.facts()].filter((facts): facts is DeckFacts | PageFacts => !!facts);
    const sum = (pick: (facts: DeckFacts | PageFacts) => number) => all.reduce((total, facts) => total + pick(facts), 0);
    return { read: sum((f) => f.read), kept: sum((f) => f.kept), pictures: sum((f) => f.rendered), keptPictures: sum((f) => f.keptPictures) };
  }

  /** True while a change of the given outline has not been announced. */
  #untold = false;

  /** An outline set or taken away is told once, also where that needs a load or waits for one. */
  #noteOutline(changed: PropertyValues): void {
    const real = changed.has('outline') && !!(changed.get('outline') || this.#parts.host.outline);
    if (real && !this.#several) this.#untold = true;
  }

  /** Takes over `src`, `sources` and what else changes how the PDFs are read. */
  update(changed: PropertyValues): void {
    const { src, sources } = this.#parts.host;
    const list = listed(sources);
    const another = list !== this.#listed || (changed.has('src') && !list);
    if (another) {
      this.#listed = list;
      this.#parts.missing.drop();
      this.#untold = false;
      this.#url = loadedFrom(sources, src);
    }
    this.#noteOutline(changed);
    const anew = !this.#retell(changed, another) && this.#pages !== null && anyOf(changed, 'plainPreviews', 'noReadTitles', 'deckTitle');
    if (another || anew || changed.has('workerSrc')) void this.load();
    if (!this.#pages || another) return;
    if (anyOf(changed, 'leafBookmarks', 'structure')) void this.load();
    // An outline for the element is one of one PDF; each of several brings its own.
    else if (!this.#several && GIVEN.some((name) => changed.has(name))) this.#outlineChanged(changed.has('outline'));
  }

  /** Several PDFs called otherwise (the whole, or their names, keys, titles, outlines): the model is built anew in place from
   *  what was read. Nothing is loaded, no preview made again, the reader keeps place and selection. False: to be read anew. */
  #retell(changed: PropertyValues, another: boolean): boolean {
    const { host, reload } = this.#parts;
    if (another || !anyOf(changed, 'sources', 'deckTitle') || anyOf(changed, 'plainPreviews', 'noReadTitles', 'workerSrc')) return false;
    if (!this.#several || !this.#pages || this.state.status !== 'ready') return false;
    const open = new Set(this.#inputs.map((input) => input.url));
    const inputs = this.#several.map(inputOf).filter((input) => open.has(input.url));
    if (host.deckTitle === this.#titled && JSON.stringify(inputs) === JSON.stringify(this.#inputs)) return true;
    const told = retold(this.#perPdf, inputs, host.leafBookmarks);
    if (!told) return false;
    [this.#inputs, this.#perPdf, this.#titled] = [inputs, told, host.deckTitle];
    const model = buildDeckModel(told.map(({ source }) => source), { title: host.deckTitle });
    reload.remodel(model);
    for (const name of ['loaded', 'ready'] as const) this.#announce(name, { title: model.title, frames: model.frames.length, pages: model.numPages, model });
    return true;
  }

  /** The PDF shown, where it is one: what it is read with. */
  get #one(): Input {
    const { host } = this.#parts;
    const given = this.#listed ? inputOf(host.sources![0]) : {
      url: this.#url!, name: this.name, key: '', title: null, cacheKey: host.cacheKey, outline: null, pageTags: null,
    };
    return { ...given, url: this.#url!, outline: host.outline ?? given.outline, pageTags: host.pageTags ?? given.pageTags };
  }

  /** The model of the one PDF shown. */
  build(raw: RawDocument, settings: ModelSettings): DocumentModel {
    return modelOfOne(this.#one, raw, settings, this.#parts.host.deckTitle);
  }

  /**
   * Another outline for the PDF shown: the model is built anew in place, so that the reader
   * keeps their place. Where the headings are still on their way, or the PDF's own were never
   * looked up and are wanted now, it loads again.
   */
  #outlineChanged(outlined: boolean): void {
    const { leafBookmarks, structure } = this.#parts.host;
    const { outline } = this.#one;
    if (this.state.status !== 'ready' || this.state.structure < 1 || !this.#raw || !(outline || this.#raw.own)) {
      void this.load();
      return;
    }
    const raw = { ...this.#raw.raw, outline: outline ?? this.#raw.raw.outline };
    const mode = resolveLeafMode(raw, this.state.model!.frames.length, leafBookmarks);
    this.#parts.reload.remodel(this.build(raw, { leafBookmarks: mode, structure }));
    // The new model reaches the element's properties with the next update.
    if (outlined) queueMicrotask(() => this.#sayOutline());
  }

  #sayOutline(): void {
    this.#untold = false;
    this.#parts.host.dispatchEvent(new CustomEvent<OutlineDetail>('outlinechange', {
      detail: { given: this.#parts.host.outline !== null }, bubbles: true, composed: true,
    }));
  }

  /** See the element's `reload`. */
  async reload(url?: string): Promise<boolean> {
    if (this.#several) {
      if (!this.#parts.host.isConnected) return false;
      await this.load();
      return this.status === 'ready';
    }
    if (url !== undefined) this.#url = url;
    if (!this.#url || !this.#parts.host.isConnected) return false;
    if (!this.state.model || !this.#pages || this.state.status !== 'ready' || this.state.structure < 1) {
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
    const pages = model ? this.#pages : null;
    if (pages !== this.#deckPages) this.#reading = new Reading();
    this.#deckPages = pages;
    this.#deck = model && pages ? deckOf({
      urls: this.#shownUrls, model, pages, thumbs: this.#parts.previews.source!, reading: this.#reading,
      facts: () => (this.#pages === pages ? this.facts : null), parts: this.#deckParts(model),
    }) : null;
    if (was || this.#deck) this.#parts.extensions.document(this.#deck, was);
  }

  /** What a deck says of each of its PDFs beyond the model. */
  #deckParts(model: DocumentModel): { name: string; given: boolean; tags: readonly PageTag[]; alone(): DocumentModel }[] {
    if (model.sources.length < 2) return [{ name: this.name, given: this.#one.outline !== null, tags: this.#one.pageTags ?? [], alone: () => model }];
    return this.#perPdf.map(({ source }, i) => ({
      name: this.#inputs[i].name, given: this.#inputs[i].outline !== null, tags: this.#inputs[i].pageTags ?? [], alone: () => buildModel(source.raw, source.settings),
    }));
  }

  /** See `ViewerContext.restructure`. */
  restructure(at: number, { tags, ...change }: Parameters<ViewerContext['restructure']>[1]): void {
    const { host, missing, reload } = this.#parts;
    const several = this.#several;
    if (!several) {
      if (tags !== undefined) host.pageTags = tags;
      if (change.outline !== undefined) missing.adopt(change.outline);
      return;
    }
    const input = this.#inputs[at];
    const read = this.#perPdf[at];
    const index = several.findIndex((source) => source.url === input?.url && inputOf(source).key === input.key);
    if (index < 0 || !read || this.state.status !== 'ready') return;
    const sources = several.map((source, i) => (i === index ? { ...source, ...change, pageTags: tags === undefined ? source.pageTags : tags } : source));
    const outline = change.outline === null ? read.own : change.outline ?? read.source.raw.outline;
    // Its own bookmarks were never looked up: the PDFs are read anew.
    if (!outline) return missing.read(sources);
    this.#inputs[at] = inputOf(sources[index]);
    this.#perPdf[at] = { ...read, source: withOutline(read.source, outline, this.#inputs[at], host.leafBookmarks) };
    host.sources = sources;
    reload.remodel(buildDeckModel(this.#perPdf.map(({ source }) => source), { title: host.deckTitle }));
  }

  #unload(): void {
    this.#loadId++;
    this.#tellExtensions(null);
    this.#parts.text.close();
    this.#parts.previews.drop();
    this.#parts.search.drop();
    this.#pages = null;
    this.#raw = null;
    const task = this.#task;
    this.#task = null;
    if (task) void task.destroy().catch(() => {});
    const opening = this.#opening;
    this.#opening = null;
    if (opening) void opening.destroy().catch(() => {});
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
    const several = this.#several;
    this.state.opening = null;
    if (!url && !several) {
      this.state.status = 'idle';
      return;
    }
    this.state.status = 'loading';
    this.state.loadProgress = null;
    this.state.bytes = null;
    try {
      if (several) await this.#readSeveral(id, several.map(inputOf));
      else await this.#read(id, url!);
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
    const given = this.#one;
    const thumbs = await PdfThumbnailSource.create(doc, { enhance: !host.plainPreviews, kept: await keptUnder(given.cacheKey) });
    if (id !== this.#loadId) {
      thumbs.destroy();
      return;
    }
    this.#inputs = [given];
    this.#take(joinPages([doc]), thumbs, [url]);
    // A given outline takes the place of the bookmarks, whose targets are then not looked up.
    const { outline } = given;
    const found = outline ? { raw: { ...read.raw, outline }, skeleton: { items: [], flat: [] } } : read;
    this.#raw = { raw: read.raw, own: !outline };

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
    if (host.outline || this.#untold) this.#sayOutline();
    void text.read(id, this.#pages!, model);
  }

  /** Shows the slides with the headings whose targets are known by now. */
  #show({ raw, skeleton }: Skeleton, leafBookmarks: Exclude<LeafBookmarks, 'auto'>, resolved: number): void {
    const total = skeleton.flat.length;
    const outline = resolved >= total ? raw.outline : outlinePrefix(raw.outline, resolved);
    this.#adoptModel(this.build({ ...raw, outline }, { leafBookmarks, structure: this.#parts.host.structure }));
    this.state.structure = total === 0 ? 1 : resolved / total;
    if (this.#parts.search.query.trim() !== '') this.#parts.search.run();
  }

  /** Puts a model of the pages shown into the grid. */
  #adoptModel(model: DocumentModel): void {
    const { scroll, view, folds, previews, search } = this.#parts;
    scroll.keepThrough(model);
    this.setModel(model);
    view.adopt(model);
    folds.adopt(model);
    previews.forgetCovers();
    search.use(new SearchIndex(model));
  }

  /**
   * Reads several PDFs into one model. All are opened and their outlines read before the first
   * view; one that fails is left out and named.
   */
  async #readSeveral(id: number, inputs: readonly Input[]): Promise<void> {
    const { host, scroll, address, text, panels, search } = this.#parts;
    const stale = () => id !== this.#loadId;
    this.state.opening = { open: 0, total: inputs.length };
    const opening = openSources(inputs, (input) => this.params(input.url), (open, total) => {
      if (!stale()) this.state.opening = { open, total };
    });
    this.#opening = opening;
    const { docs, failed } = await opening.promise;
    if (stale()) return;
    const opened = inputs.flatMap((input, i) => (docs[i] ? [{ input, doc: docs[i] }] : []));
    if (opened.length === 0) throw failed[0].error;
    let sources = await Promise.all(opened.map(({ input, doc }) => readSource(input, doc as unknown as PdfDocumentLike, host, stale)));
    if (!host.noReadTitles) sources = await withFirstTitles(sources, opened.map(({ doc }) => doc as unknown as PdfTextSource));
    const pages = joinPages(opened.map(({ doc }) => doc));
    const keys = opened.map(({ input }) => input.cacheKey);
    const thumbs = await PdfThumbnailSource.create(pages, { enhance: !host.plainPreviews, kept: await keptFor(keys, pages) });
    if (stale()) {
      thumbs.destroy();
      return;
    }
    this.#inputs = opened.map(({ input }) => input);
    [this.#perPdf, this.#titled] = [sources.map((source, i) => ({ source, own: opened[i].input.outline ? null : [...source.raw.outline] })), host.deckTitle];
    this.#take(pages, thumbs, this.#inputs.map((input) => input.url));
    const model = buildDeckModel(sources, { title: host.deckTitle });
    scroll.startHold();
    this.#adoptModel(model);
    this.state.structure = 1;
    if (search.query.trim() !== '') search.run();
    this.state.status = 'ready';
    const detail = { title: model.title, frames: model.frames.length, pages: model.numPages, model };
    this.#announce('loaded', detail);
    if (host.deepLinks) address.apply();
    this.#announce('ready', detail);
    scroll.endHold();
    if (failed.length > 0) {
      const names = failed.map(({ index }) => inputs[index].name).join(', ');
      panels.say(`${failed.length} of ${inputs.length} PDFs could not be opened: ${names}`);
    }
    void text.read(id, pages, model);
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
  #take(pages: Pages, thumbs: PdfThumbnailSource, urls: readonly string[]): void {
    this.#pages = pages;
    this.#parts.previews.adopt(thumbs);
    this.#shownUrls = urls.map((url) => this.#resolve(url));
  }

  /**
   * Puts a PDF in the place of the one shown, which is kept for a comparison: the host may
   * ask for it next. Returns the number of the new one.
   */
  replace(task: PDFDocumentLoadingTask, doc: PDFDocumentProxy, thumbs: PdfThumbnailSource, url: string): number {
    const old = this.state.model!;
    this.#parts.previews.drop();
    const read = this.#parts.text.handOver();
    const spare: OtherDeck | null = this.#task && this.#pages ? {
      url: this.#shownUrls[0], task: this.#task, doc: this.#pages.docs[0], model: old, ...read,
    } : null;
    this.#others.keep(spare);
    if (!spare) read.facts?.close();

    const id = ++this.#loadId;
    this.#task = task;
    this.#take(joinPages([doc]), thumbs, [url]);
    return id;
  }

  /** Lets go of the version shown before, if nobody asked for it. */
  dropSpare(): void {
    this.#others.drop();
  }

  /** What PDF.js needs to load a PDF from this address. */
  params(url: string) {
    return loadParams(this.#resolve(url), this.#parts.host.workerSrc);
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
      readTitles: !this.#parts.host.noReadTitles,
      idle: () => this.#parts.previews.source?.whenIdle() ?? Promise.resolve(),
    });
  }

  /** The small pictures of an opened deck, for the lightbox. */
  readonly pictureOf = (deck: Deck): ThumbnailSource | null => this.#others.thumbsOf(deck);
}
