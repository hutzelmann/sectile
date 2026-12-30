/*
 * What the comparison holds: the other version of the deck, the result and how far it is, and
 * what the reader asked to see of it.
 */
import type { SpotlightProvider } from '../logic/spotlight.js';
import {
  carryOver, diffSlides, picturesDiffer, slideSignatures, summarizeChanges, withVisualChanges, type ChangesSummary, type DeckDiff,
} from '../logic/diff.js';
import { flagsOf, readResult, type DifftychResult } from '../logic/result.js';
import type { Deck, OpenedDeck, ViewerContext } from '../../viewer/extension.js';

/** Above this share of changed slides, the flags say nothing and are only shown on request. */
const MOSTLY_CHANGED = 1 / 3;
/** Slides whose pictures are rendered side by side; a rendering takes at least one animation frame. */
const PICTURE_BATCH = 3;

/** Detail of the `changes` event, and the value of the `changes` property. */
export interface ChangesDetail extends ChangesSummary {
  /** URL of the version compared with, as given in `base`. */
  base: string;
  /** False while the pictures of slides with unchanged text are still being compared. */
  complete: boolean;
  /** True when more than a third of the slides changed; cards and map then carry no flags. */
  mostlyChanged: boolean;
}

/** Brings what `difftych compare` wrote of the version at `base` and the PDF at `url`. */
export type Compare = (files: { url: string; base: string }) => Promise<unknown>;

export type Phase = 'off' | 'waiting' | 'reading' | 'pictures' | 'done' | 'failed';

/** The result of the comparison, looked up for the slides of the new version of the deck. */
function carryDiff(diff: DeckDiff, was: Deck, deck: Deck, target: readonly number[]): DeckDiff {
  const move = (index: number): number => target[index] ?? -1;
  const carried: DeckDiff = {
    status: deck.model.frames.map(() => 'same'),
    baseOf: deck.model.frames.map(() => -1),
    removed: diff.removed.map((slide) => ({ base: slide.base, after: slide.after >= 0 ? move(slide.after) : -1 })),
  };
  for (let i = 0; i < was.model.frames.length; i++) {
    if (move(i) < 0) continue;
    carried.status[move(i)] = diff.status[i];
    carried.baseOf[move(i)] = diff.baseOf[i];
  }
  return carried;
}

export class ChangesState {
  ctx: ViewerContext | null = null;
  base: string | null = null;
  baseKey: string | null = null;
  spotlight: SpotlightProvider | null = null;
  only = false;
  /** The version named by `base`, once it is loaded. */
  other: OpenedDeck | null = null;
  /** The comparison with `base`; null until there is one. */
  diff: DeckDiff | null = null;
  /** True while `diff` is carried over from before a reload or a change of `base`. */
  stale = false;
  phase: Phase = 'off';
  progress = 0;
  /** The slides that changed, are new or moved, in order. */
  flagged: readonly number[] = [];
  mostlyChanged = false;
  /** The slide the reader last stepped to with "next change". */
  cursor: number | null = null;
  #complete = false;
  #run = 0;
  /** The difftych result that `diff` was made from, if it was. */
  found: DifftychResult | null = null;
  /** Why the last comparison failed. */
  failure = '';
  /** True when it failed because the earlier version could not be read. */
  unreadable = false;
  readonly #normalize: ((text: string) => string) | undefined;
  readonly #compare: Compare | undefined;

  constructor(normalize?: (text: string) => string, compare?: Compare) {
    this.#normalize = normalize;
    this.#compare = compare;
  }

  /** True when difftych compares; else the text and the pictures of the slides are. */
  get byResult(): boolean {
    return this.#compare !== undefined;
  }

  /** True while cards and map carry the flags. */
  get showFlags(): boolean {
    return this.diff !== null && (!this.mostlyChanged || this.only);
  }

  #keep(diff: DeckDiff | null): void {
    this.diff = diff;
    if (!diff) this.found = null;
    const flagged: number[] = [];
    diff?.status.forEach((kind, index) => { if (kind !== 'same') flagged.push(index); });
    this.flagged = flagged;
    this.mostlyChanged = flagged.length > (diff?.status.length ?? 0) * MOSTLY_CHANGED;
  }

  #closePanel(): void {
    this.ctx?.panel(null);
  }

  close(): void {
    this.other?.close();
    this.other = null;
  }

  /** The counts and the page labels of what changed; null without `base` and while comparing. */
  result(): ChangesDetail | null {
    const model = this.ctx?.deck?.model;
    const diff = this.diff;
    if (!model || !diff || !this.base || this.stale) return null;
    const summary = summarizeChanges(diff, model.frames, this.other?.model.frames ?? model.frames);
    return { ...summary, base: this.base, complete: this.#complete, mostlyChanged: this.mostlyChanged };
  }

  /** Several PDFs are shown as one: there is no earlier version of that to compare with. */
  get several(): boolean {
    return (this.ctx?.deck?.sources.length ?? 0) > 1;
  }

  /** The PDF shown is another, is read anew, or is gone. */
  document(deck: Deck | null, was: Deck | null): void {
    this.#run++;
    this.#closePanel();
    if (!deck) {
      this.close();
      this.#keep(null);
      this.stale = false;
      this.cursor = null;
    } else if (was) {
      const target = carryOver(was.model.frames, deck.model.frames);
      // What is flagged stays until the new comparison is there, marked as out of date.
      this.#keep(this.diff && carryDiff(this.diff, was, deck, target));
      this.stale = this.diff !== null;
      const cursor = this.cursor === null ? -1 : target[this.cursor] ?? -1;
      this.cursor = cursor >= 0 ? cursor : null;
    }
    this.unreadable = false;
    this.phase = this.base && !this.several ? 'waiting' : 'off';
    if (deck) void this.compare();
  }

  /** `base` is another. */
  rebase(): void {
    this.#run++;
    this.#closePanel();
    if (!this.base || this.several) {
      this.close();
      this.#keep(null);
      this.stale = false;
      this.phase = 'off';
    } else {
      this.stale = this.diff !== null;
      this.phase = 'waiting';
      void this.compare();
    }
    this.ctx?.refresh();
  }

  /**
   * Compares the PDF shown with the version named by `base`: by the result the page brings,
   * else by slide text first, then by the pictures of the slides whose text is equal.
   */
  async compare(): Promise<void> {
    const id = ++this.#run;
    const live = () => id === this.#run;
    const ctx = this.ctx;
    const deck = ctx?.deck;
    if (!this.base || !ctx || !deck || this.several) return;
    try {
      // The page may name another version right after the PDF shown is read anew.
      if (this.#compare) await new Promise((done) => setTimeout(done));
      else await deck.texts();
      if (!live()) return;
      const url = new URL(this.base, document.baseURI).href;
      this.phase = 'reading';
      this.progress = 0;
      ctx.refresh();
      if (url === deck.sources[0].url) {
        // Compared with itself: nothing to read.
        this.close();
        this.found = null;
        const frames = deck.model.frames;
        this.#set({ status: frames.map(() => 'same'), baseOf: frames.map((_, i) => i), removed: [] }, true);
        this.#finish();
        return;
      }
      if (this.#compare) await this.#byResult(deck, url, live, this.#compare);
      else await this.#byTextAndPictures(deck, url, live);
    } catch (error) {
      if (!live()) return;
      this.#keep(null);
      this.stale = false;
      this.phase = 'failed';
      this.failure = error instanceof Error ? error.message : '';
      ctx.refresh();
    }
  }

  /** The earlier version is opened for its model; what changed is told by the result. */
  async #byResult(deck: Deck, url: string, live: () => boolean, compare: Compare): Promise<void> {
    const [asked, opened] = await Promise.allSettled([compare({ url: deck.sources[0].url, base: url }), this.#openBase(url, live)]);
    if (!live()) return;
    this.unreadable = opened.status === 'rejected';
    if (opened.status === 'rejected') throw opened.reason;
    if (asked.status === 'rejected') throw asked.reason;
    const [value, base] = [asked.value, opened.value];
    if (!base) return;
    const result = readResult(value);
    const diff = result && flagsOf(result, deck.model.frames, base.model.frames);
    if (!diff) throw new Error(result ? 'The result belongs to other files.' : 'This is no result of difftych.');
    this.found = result;
    this.#set(diff, true);
    this.#finish();
  }

  async #byTextAndPictures(deck: Deck, url: string, live: () => boolean): Promise<void> {
    const shown = await deck.texts();
    const base = await this.#openBase(url, live);
    if (!base || !live()) return;
    const texts = await base.texts((share) => {
      if (!live() || share >= 1) return;
      this.progress = share;
      this.ctx?.refresh();
    });
    if (!live()) return;
    const byText = diffSlides(
      slideSignatures(base.model.frames, texts, this.#normalize),
      slideSignatures(deck.model.frames, shown, this.#normalize),
    );
    this.#set(byText, false);
    this.phase = 'pictures';
    this.progress = 0;
    await this.#comparePictures(base, deck, byText, live);
    if (live()) this.#finish();
  }

  #finish(): void {
    this.phase = 'done';
    this.ctx?.refresh();
  }

  /** The base version: the one held, or opened now. */
  async #openBase(url: string, live: () => boolean): Promise<OpenedDeck | null> {
    if (this.other?.sources[0].url === url) return this.other;
    const deck = await this.ctx!.openDeck(url, { cacheKey: this.baseKey });
    if (!live()) {
      deck.close();
      return null;
    }
    this.close();
    this.other = deck;
    return deck;
  }

  /**
   * Looks at the slides whose text is unchanged: a small rendering of each, in both
   * versions, reduced to a coarse grid. Slides whose grids differ become `changed`.
   */
  async #comparePictures(base: OpenedDeck, deck: Deck, byText: DeckDiff, live: () => boolean): Promise<void> {
    const queue = deck.model.frames.filter((frame) => byText.status[frame.index] === 'same' && byText.baseOf[frame.index] >= 0);
    const found: number[] = [];
    let shown = 0;
    let shownAt = performance.now();
    for (let at = 0; at < queue.length; at += PICTURE_BATCH) {
      await Promise.all(queue.slice(at, at + PICTURE_BATCH).map(async (frame) => {
        const old = base.model.frames[byText.baseOf[frame.index]];
        const [before, after] = await Promise.all([
          base.signature(old.index, old.pages.length - 1),
          deck.signature(frame.index, frame.pages.length - 1),
        ]);
        if (before && after && picturesDiffer(before, after)) found.push(frame.index);
      }));
      if (!live()) return;
      const now = performance.now();
      if (now - shownAt > 500) {
        shownAt = now;
        this.progress = Math.min(1, (at + PICTURE_BATCH) / queue.length);
        if (found.length > shown) {
          shown = found.length;
          this.#set(withVisualChanges(byText, found), false);
        } else {
          this.ctx?.refresh();
        }
      }
    }
    this.#set(withVisualChanges(byText, found), true);
  }

  #set(diff: DeckDiff, complete: boolean): void {
    this.stale = false;
    this.#complete = complete;
    this.#keep(diff);
    // With "only changes" the grid holds other slides afterwards: keep the place.
    this.ctx?.refresh({ keepPlace: this.only });
    const detail = this.result();
    if (detail) this.ctx?.emit('changes', detail);
  }

  toggleOnly(): void {
    const on = !this.only;
    this.only = on;
    const flagged = this.flagged;
    if (on && flagged.length > 0) {
      // Go on from the first change at or after what is in view.
      const from = this.ctx?.top ?? 0;
      this.ctx?.refresh({ show: flagged.find((index) => index >= from) ?? flagged[flagged.length - 1] });
    } else {
      this.ctx?.refresh({ keepPlace: true });
    }
  }

  /** Goes to the next or the previous slide that changed, round and round. */
  step(direction: 1 | -1): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const inGrid = new Set(ctx.shown);
    const frames = this.flagged.filter((index) => inGrid.has(index));
    if (frames.length === 0) return;
    const top = ctx.top ?? 0;
    const from = this.cursor ?? (direction === 1 ? top - 1 : top);
    const next = direction === 1
      ? frames.find((index) => index > from) ?? frames[0]
      : frames.findLast((index) => index < from) ?? frames[frames.length - 1];
    ctx.reveal(next, { mark: true, centre: true });
    this.cursor = next;
  }
}
