/*
 * The text of the slides and the links between them, read in the background once the slides are
 * shown, what the pages of the PDF shown keep for that, and the titles read from the slides.
 */
import type { DocumentModel, Frame } from '../core/model.js';
import type { SearchIndex } from '../core/search.js';
import type { PageLines } from '../core/titles.js';
import { PageFacts, type DeckFacts } from '../pdf/facts.js';
import type { Pages } from '../pdf/joined.js';
import { deckPages } from './pages.js';
import type { ViewerParts } from './parts.js';
import { titleOf, titlesBySource } from './util.js';

/** Slides whose text is read at the same time. More reads sooner and takes more from the previews being made. */
const AT_ONCE = 8;

export class SlideText {
  readonly #parts: ViewerParts;
  /** Text of each frame of the PDF shown, as far as it is read. */
  #texts: string[] = [];
  #done = false;
  /** Title read from each slide, by its index; empty until the text of all slides is read. */
  #titles: readonly (string | null)[] = [];
  /** Text, links and pictures of the pages of the PDF shown, kept under `cacheKey`. */
  #facts: DeckFacts | null = null;
  #lastUpdate = 0;

  constructor(parts: ViewerParts) {
    this.#parts = parts;
  }

  /** The text of each slide, as far as it is read. */
  get texts(): readonly string[] {
    return this.#texts;
  }

  get facts(): DeckFacts | null {
    return this.#facts;
  }

  get titles(): readonly (string | null)[] {
    return this.#titles;
  }

  /** What a slide is called, see `titleOf`. */
  titleOf(frame: Frame): string | null {
    return titleOf(frame, this.#titles);
  }

  /** Forgets the texts, for another PDF. */
  reset(): void {
    this.#texts = [];
    this.#done = false;
    this.#titles = [];
  }

  /** Lets go of what the pages keep, with the PDF they are of. */
  close(): void {
    this.#facts?.close();
    this.#facts = null;
  }

  /** What was read, for whoever holds on to the PDF shown; it is then no longer this one's. */
  handOver(): { texts: string[]; read: boolean; facts: PageFacts | null } {
    // Only a single PDF is ever held beside the one shown.
    const read = { texts: this.#texts, read: this.#done, facts: this.#facts?.only ?? null };
    this.#facts = null;
    return read;
  }

  /** The texts of the slides that stay in a new version of the PDF, also put into its index. */
  carried(frame: (index: number) => number, index: SearchIndex): string[] {
    const texts: string[] = [];
    this.#texts.forEach((text, i) => {
      if (frame(i) < 0) return;
      texts[frame(i)] = text;
      index.setFrameText(frame(i), text);
    });
    // Their titles stay too until the new version is read through.
    const read: (string | null)[] = [];
    this.#titles.forEach((title, i) => {
      if (frame(i) >= 0) read[frame(i)] = title;
    });
    this.#name(read, index);
    return texts;
  }

  /** Starts anew from these texts, to be read again. */
  adopt(texts: string[]): void {
    this.#texts = texts;
    this.#done = false;
  }

  /** Reads the slide text in the background, giving way to preview rendering. */
  async read(id: number, pages: Pages, model: DocumentModel): Promise<void> {
    const stale = () => id !== this.#parts.document.loadId;
    if (model.frames.length === 0) this.#parts.search.state.progress = 1;
    const linkCache = new Map<string, number | null>();
    const facts = await PageFacts.openAll(this.#parts.document.cacheKeys, pages.where);
    if (stale()) {
      facts.close();
      return;
    }
    this.#facts = facts;
    const heads: PageLines[] = [];
    // Several slides are asked for at a time: one by one, each waits for its turn in the worker
    // and on the page, which for a few hundred slides is most of the time.
    for (let first = 0; first < model.frames.length; first += AT_ONCE) {
      // At rest nothing is read: the reading goes on when the element is shown again.
      if (this.#parts.view.rest.on) await this.#parts.view.rest.over();
      if (stale()) return;
      const batch = model.frames.slice(first, first + AT_ONCE);
      const texts = await Promise.all(batch.map((frame) => this.#readFrame(heads, facts, pages, model, frame, linkCache)));
      const index = this.#parts.search.index;
      if (stale() || !index) return;
      batch.forEach((frame, i) => {
        index.setFrameText(frame.index, texts[i]);
        this.#texts[frame.index] = texts[i];
      });
      const now = performance.now();
      const done = first + AT_ONCE >= model.frames.length;
      if (done || now - this.#lastUpdate > 400) {
        this.#lastUpdate = now;
        this.#tell(index);
        // Let the browser handle input between batches.
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
    if (stale()) return;
    facts.flush();
    this.#done = true;
    this.#nameFrom(model, heads);
    this.#parts.document.reading.done(this.#texts, model.frames.map((frame) => this.#titles[frame.index] ?? null));
    // Who wants the version shown before asks for it right away; else nobody will.
    setTimeout(() => {
      if (!stale()) this.#parts.document.dropSpare();
    }, 0);
  }

  /** The text of a slide; its heading lines and its links are taken along. */
  async #readFrame(
    heads: PageLines[], facts: DeckFacts, pages: Pages, model: DocumentModel, frame: Frame, cache: Map<string, number | null>,
  ): Promise<string> {
    let text = '';
    try {
      text = await facts.frameText(pages.docs, deckPages(model, frame));
    } catch {
      // A page without readable text stays searchable by its title.
    }
    await this.#collectHead(heads, facts, pages, model, frame);
    // The same pass collects the links between slides.
    await this.#readLinks(facts, pages, model, frame, cache);
    return text;
  }

  /** The lines of a slide that can hold its title, unless no titles are wanted. */
  async #collectHead(heads: PageLines[], facts: DeckFacts, pages: Pages, model: DocumentModel, frame: Frame): Promise<void> {
    if (this.#parts.host.noReadTitles) return;
    try {
      heads[frame.index] = await facts.frameHead(pages.docs, deckPages(model, frame));
    } catch {
      heads[frame.index] = { portrait: false, lines: [] };
    }
  }

  async #readLinks(
    facts: DeckFacts, pages: Pages, model: DocumentModel, frame: Frame, cache: Map<string, number | null>,
  ): Promise<void> {
    try {
      for (const page of deckPages(model, frame)) {
        for (const target of await facts.pageLinks(pages.docs, page, cache)) {
          this.#parts.selection.addLink(frame.index, model.frameOfPage[target]);
        }
      }
    } catch {
      // A page whose links cannot be read has none to show.
    }
  }

  /** Reads the titles from the lines of all slides; all at once, as the rule needs the whole deck. */
  #nameFrom(model: DocumentModel, heads: PageLines[]): void {
    const index = this.#parts.search.index;
    if (!index) return;
    this.#name(titlesBySource(model, heads), index);
    if (this.#parts.search.query.trim() !== '') this.#parts.search.run();
  }

  /** Takes these titles read from the slides, for what is drawn and for the search. */
  #name(read: readonly (string | null)[], index: SearchIndex): void {
    this.#titles = read;
    for (const frame of index.model.frames) index.setFrameTitle(frame.index, titleOf(frame, read));
    this.#parts.host.requestUpdate();
  }

  /** Says how far the reading is. */
  #tell(index: SearchIndex): void {
    this.#parts.search.state.progress = index.progress;
    this.#parts.document.reading.advance(index.progress);
    this.#parts.selection.countLinks();
    if (this.#parts.search.query.trim() !== '') this.#parts.search.run();
  }
}
