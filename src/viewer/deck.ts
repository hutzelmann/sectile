/*
 * The PDFs the element has open: what is behind the `Deck` an extension reads, and another
 * version held to compare with.
 */
import { getDocument, type PDFDocumentLoadingTask, type PDFDocumentProxy } from 'pdfjs-dist';
import { buildModel, type DocumentModel, type ModelSettings } from '../core/model.js';
import type { PageTag } from '../core/pagetags.js';
import { readTitles, type PageLines } from '../core/titles.js';
import { PageFacts, type DeckFacts } from '../pdf/facts.js';
import type { Pages } from '../pdf/joined.js';
import { readRawDocument, type PdfDocumentLike } from '../pdf/load.js';
import { renderPictureSignature } from '../pdf/picture.js';
import { extractFrameText, extractPage } from '../pdf/text.js';
import { RenderStore } from '../pdf/store.js';
import { PdfThumbnailSource, type ThumbnailSource } from '../pdf/thumbs.js';
import type { Deck, OpenedDeck } from './extension.js';
import { lastPage, pageIfAny } from './pages.js';
import { fileNameOf } from './util.js';

/** A PDF beside the one shown: its document, slides and their text. */
export interface OtherDeck {
  /** Absolute URL it was loaded from. */
  url: string;
  task: PDFDocumentLoadingTask;
  doc: PDFDocumentProxy;
  model: DocumentModel;
  /** Text of each frame, as far as it is read. */
  texts: string[];
  /** True when `texts` is complete. */
  read: boolean;
  /** Text, links and pictures of its pages, kept under its key where it has one. */
  facts: PageFacts | null;
}

const flushing = new WeakMap<PageFacts | DeckFacts, ReturnType<typeof setTimeout>>();

/** Writes what was read of the pages once no more of it comes for a moment. */
function flushSoon(facts: PageFacts | DeckFacts): void {
  clearTimeout(flushing.get(facts));
  flushing.set(facts, setTimeout(() => facts.flush(), 100));
}

/** The picture of a page, taken from what is kept where it is. */
async function pictureOf(facts: PageFacts | null, doc: PDFDocumentProxy, page: number): Promise<Uint8Array | null> {
  if (!facts) return renderPictureSignature(doc, page);
  const found = await facts.picture(doc, page);
  flushSoon(facts);
  return found;
}

function discard(deck: OtherDeck | null): void {
  if (!deck) return;
  deck.facts?.close();
  void deck.task.destroy().catch(() => {});
}

/** The store and the key to keep previews and readings under, or nothing without a key or store. */
export async function keptUnder(key: string | null | undefined): Promise<{ store: RenderStore; key: string } | undefined> {
  if (!key) return undefined;
  const store = await RenderStore.open();
  return store ? { store, key } : undefined;
}

/** The texts of a PDF while they are read. */
export class Reading {
  #share = 0;
  #done!: (texts: readonly string[]) => void;
  readonly #texts = new Promise<readonly string[]>((resolve) => { this.#done = resolve; });
  readonly #listeners = new Set<(share: number) => void>();
  #named!: (titles: readonly (string | null)[]) => void;
  readonly #titles = new Promise<readonly (string | null)[]>((resolve) => { this.#named = resolve; });

  #tell(listener: (share: number) => void): void {
    try {
      listener(this.#share);
    } catch (error) {
      // A listener of an extension must not stop the reading.
      this.#listeners.delete(listener);
      console.error('sectile: a listener of the text reading failed', error);
    }
  }

  advance(share: number): void {
    this.#share = share;
    for (const listener of this.#listeners) this.#tell(listener);
  }

  done(texts: readonly string[], titles: readonly (string | null)[] = []): void {
    this.advance(1);
    this.#listeners.clear();
    this.#done(texts);
    this.#named(titles);
  }

  /** The titles read from the slides, once all text is read. */
  titles(): Promise<readonly (string | null)[]> {
    return this.#titles;
  }

  texts(progress?: (share: number) => void): Promise<readonly string[]> {
    if (progress) {
      if (this.#share < 1) this.#listeners.add(progress);
      this.#tell(progress);
    }
    return this.#texts;
  }
}

/** The PDF shown, as the element holds it. */
export interface Shown {
  /** Of each PDF, in order. */
  urls: readonly string[];
  model: DocumentModel;
  pages: Pages;
  thumbs: ThumbnailSource;
  /** What is kept of its pages, once that is opened; null before and after. */
  facts(): DeckFacts | null;
  reading: Reading;
  /** Of each PDF: its file name, whether its headings were given, and its model as when shown alone. */
  parts: readonly { name: string; given: boolean; tags: readonly PageTag[]; alone(): DocumentModel }[];
}

export function deckOf({ urls, model, pages, thumbs, facts, reading, parts }: Shown): Deck {
  /** As `pictureOf`, for a deck page. */
  const signatureOf = async (page: number): Promise<Uint8Array | null> => {
    const kept = facts();
    if (!kept) {
      const at = pages.where(page);
      return renderPictureSignature(pages.docs[at.source], at.page);
    }
    const found = await kept.picture(pages.docs, page);
    flushSoon(kept);
    return found;
  };
  return {
    sources: model.sources.map((source, i) => {
      let alone: DocumentModel | null = null;
      return {
        key: source.key, url: urls[i], title: model.sources.length > 1 ? source.title : model.title,
        name: parts[i]?.name ?? '', pages: source.numPages, given: parts[i]?.given ?? false, tags: parts[i]?.tags ?? [],
        get model() { return alone ??= parts[i]?.alone() ?? model; },
      };
    }),
    model,
    texts: (progress) => reading.texts(progress),
    readTitles: () => reading.titles(),
    async signature(frame, step) {
      const page = pageIfAny(model, frame, step);
      if (page === undefined) return null;
      // Previews for the grid come first.
      await thumbs.whenIdle?.();
      return signatureOf(page);
    },
    async pageSize(frame, step) {
      const page = pageIfAny(model, frame, step);
      return page === undefined ? null : await thumbs.pageSize?.(page) ?? null;
    },
  };
}

/** What opening another PDF needs of the element. */
export interface Opening {
  /** Absolute address. */
  url: string;
  cacheKey: string | null;
  /** For `getDocument`. */
  params: Parameters<typeof getDocument>[0];
  /** How its bookmarks are read: as those of the PDF shown, since titles are compared. */
  settings: ModelSettings;
  /** Resolves when the previews of the grid are made: they come first. */
  idle(): Promise<void>;
  /** Whether titles are read from its slides. */
  readTitles: boolean;
}

async function load({ url, cacheKey, params, settings }: Opening): Promise<OtherDeck> {
  const task = getDocument(params);
  try {
    const doc = await task.promise;
    const raw = await readRawDocument(doc as unknown as PdfDocumentLike);
    return { url, task, doc, model: buildModel(raw, settings), texts: [], read: false, facts: await PageFacts.open(cacheKey) };
  } catch (error) {
    void task.destroy().catch(() => {});
    throw error;
  }
}

/** The titles read from the slides of a PDF beside the one shown, whose text is read. */
async function titlesOf(deck: OtherDeck, idle: () => Promise<void>): Promise<readonly (string | null)[]> {
  const heads: PageLines[] = [];
  for (const frame of deck.model.frames) {
    if (!deck.facts?.knows(frame.pages)) await idle();
    try {
      heads.push(deck.facts
        ? await deck.facts.frameHead(deck.doc, frame.pages)
        : (await extractPage(deck.doc, lastPage(deck.model, frame))).head);
    } catch {
      heads.push({ portrait: false, lines: [] });
    }
  }
  return readTitles(heads).map((read) => read.title);
}

/** Reads the text of the slides not read yet; false when it was told to stop. */
async function readTexts(deck: OtherDeck, reading: Reading, idle: () => Promise<void>, stopped: () => boolean): Promise<boolean> {
  let shownAt = performance.now();
  for (const frame of deck.read ? [] : deck.model.frames) {
    if (deck.texts[frame.index] !== undefined) continue;
    if (!deck.facts?.knows(frame.pages)) await idle();
    let text = '';
    try {
      text = deck.facts ? await deck.facts.frameText(deck.doc, frame.pages) : await extractFrameText(deck.doc, frame.pages);
    } catch {
      // A page without readable text is compared by its title and its picture.
    }
    if (stopped()) return false;
    deck.texts[frame.index] = text;
    const now = performance.now();
    if (now - shownAt > 400) {
      shownAt = now;
      reading.advance((frame.index + 1) / deck.model.frames.length);
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (stopped()) return false;
    }
  }
  return true;
}

/** The PDFs beside the one shown: those extensions opened, and the one shown before. */
export class OtherDecks {
  /** The version shown before the last reload, which is what is likely asked for next. */
  #spare: OtherDeck | null = null;
  readonly #open = new Map<Deck, { deck: OtherDeck; thumbs: ThumbnailSource }>();
  /** Readings of texts and pictures of other decks that are under way. */
  #reading = 0;

  /** True while another deck is read: what the grid makes ahead waits for that. */
  get busy(): boolean {
    return this.#reading > 0;
  }

  async #counted<T>(work: () => Promise<T>): Promise<T> {
    this.#reading++;
    try {
      return await work();
    } finally {
      this.#reading--;
    }
  }

  keep(spare: OtherDeck | null): void {
    discard(this.#spare);
    this.#spare = spare;
  }

  /** Nobody asked for the version shown before. */
  drop(): void {
    this.keep(null);
  }

  /** What is kept of the pages of the open ones. */
  facts(): PageFacts[] {
    return [...this.#open.values()].flatMap(({ deck }) => (deck.facts ? [deck.facts] : []));
  }

  /** Renders the slides of an opened deck large, for the lightbox. */
  thumbsOf(deck: Deck): ThumbnailSource | null {
    return this.#open.get(deck)?.thumbs ?? null;
  }

  async open(opening: Opening): Promise<OpenedDeck> {
    let held = this.#spare?.url === opening.url ? this.#spare : null;
    if (held) this.#spare = null;
    else held = await load(opening);
    const deck = held;
    const thumbs = await PdfThumbnailSource.create(deck.doc, { enhance: false });
    const reading = new Reading();
    const pictures = new Map<number, Uint8Array | null>();
    let closed = false;
    let started = false;
    let titles: Promise<readonly (string | null)[]> | null = null;
    const read = async () => {
      if (!await readTexts(deck, reading, opening.idle, () => closed)) return;
      deck.read = true;
      deck.facts?.flush();
      reading.done(deck.texts);
    };
    const opened: OpenedDeck = {
      sources: [{ key: opening.cacheKey ?? '', url: deck.url, title: deck.model.title, name: fileNameOf(deck.url), pages: deck.model.numPages, given: false, tags: [], model: deck.model }],
      model: deck.model,
      texts: (progress) => {
        if (!started) {
          started = true;
          void this.#counted(read);
        }
        return reading.texts(progress);
      },
      readTitles: () => titles ??= opened.texts().then(() => (opening.readTitles
        ? this.#counted(() => titlesOf(deck, opening.idle))
        : deck.model.frames.map(() => null))),
      signature: (frame, step) => this.#counted(async () => {
        const page = pageIfAny(deck.model, frame, step);
        if (page === undefined) return null;
        let found = pictures.get(page);
        if (found === undefined) {
          await opening.idle();
          found = await pictureOf(deck.facts, deck.doc, page);
          pictures.set(page, found);
        }
        return found;
      }),
      async pageSize(frame, step) {
        const page = pageIfAny(deck.model, frame, step);
        return page === undefined ? null : await thumbs.pageSize?.(page) ?? null;
      },
      close: () => {
        if (closed) return;
        closed = true;
        this.#open.delete(opened);
        thumbs.destroy();
        discard(deck);
      },
    };
    this.#open.set(opened, { deck, thumbs });
    return opened;
  }
}
