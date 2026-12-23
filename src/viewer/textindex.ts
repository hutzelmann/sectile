/*
 * The text of the slides and the links between them, read in the background once the slides are
 * shown, and what the pages of the PDF shown keep for that.
 */
import type { DocumentModel, Frame } from '../core/model.js';
import type { SearchIndex } from '../core/search.js';
import { PageFacts, type DeckFacts } from '../pdf/facts.js';
import type { Pages } from '../pdf/joined.js';
import { deckPages } from './pages.js';
import type { ViewerParts } from './parts.js';

export class SlideText {
  readonly #parts: ViewerParts;
  /** Text of each frame of the PDF shown, as far as it is read. */
  #texts: string[] = [];
  #done = false;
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

  /** Forgets the texts, for another PDF. */
  reset(): void {
    this.#texts = [];
    this.#done = false;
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
    for (const frame of model.frames) {
      if (stale()) return;
      // Reading gives way to previews; what is kept is taken at once.
      const steps = deckPages(model, frame);
      if (!facts.knows(steps)) await this.#parts.previews.source?.whenIdle();
      let text = '';
      try {
        text = await facts.frameText(pages.docs, steps);
      } catch {
        // A page without readable text stays searchable by its title.
      }
      const index = this.#parts.search.index;
      if (stale() || !index) return;
      index.setFrameText(frame.index, text);
      this.#texts[frame.index] = text;
      // The same pass collects the links between slides.
      await this.#readLinks(facts, pages, model, frame, linkCache);
      if (stale()) return;
      const now = performance.now();
      const done = frame.index === model.frames.length - 1;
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
    this.#parts.document.reading.done(this.#texts);
    // Who wants the version shown before asks for it right away; else nobody will.
    setTimeout(() => {
      if (!stale()) this.#parts.document.dropSpare();
    }, 0);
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

  /** Says how far the reading is. */
  #tell(index: SearchIndex): void {
    this.#parts.search.state.progress = index.progress;
    this.#parts.document.reading.advance(index.progress);
    this.#parts.selection.countLinks();
    if (this.#parts.search.query.trim() !== '') this.#parts.search.run();
  }
}
