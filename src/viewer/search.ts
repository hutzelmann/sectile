/*
 * The search: the query, which slides it and the filters let through, and what the search box
 * says about it.
 */
import type { ReactiveController } from 'lit';
import { SearchIndex } from '../core/search.js';
import type { FilterDetail } from './details.js';
import { throughFilters } from './filters.js';
import { searchStatus } from './panels.js';
import { presentFound } from './start.js';
import { drawn, type ViewerParts } from './parts.js';

export class Search implements ReactiveController {
  readonly #parts: ViewerParts;
  readonly state: {
    query: string;
    /** The slides shown; null without a search or filter. */
    matches: Set<number> | null;
    /** Share of the slide text that is read. */
    progress: number;
  };
  /** The titles and texts of the PDF shown; null without one. */
  #index: SearchIndex | null = null;
  /** What the search alone lets through; `matches` is that, narrowed by "related only". */
  #found: Set<number> | null = null;
  /** A query typed among greyed pages found nothing yet. */
  #seeking = false;
  #lastQuery = '';
  /** The sentence of an extension's filter that left nothing. */
  #emptyNote: string | null = null;
  #timer = 0;

  constructor(parts: ViewerParts) {
    this.#parts = parts;
    this.state = drawn(parts, { query: '', matches: null as Set<number> | null, progress: 0 });
    parts.host.addController(this);
  }

  hostDisconnected(): void {
    clearTimeout(this.#timer);
  }

  get index(): SearchIndex | null {
    return this.#index;
  }

  get found(): ReadonlySet<number> | null {
    return this.#found;
  }

  get matches(): Set<number> | null {
    return this.state.matches;
  }

  /** True where the pages outside the matches stay in the grid, greyed. */
  get greys(): boolean {
    return this.#parts.host.unmatched === 'grey';
  }

  /** True where every heading stays, with a placeholder for a section without a match. */
  get keepsHeadings(): boolean {
    return this.#parts.host.unmatched === 'headings';
  }

  /** The pages the grid lays out; null for all: without a filter, and where the others are greyed. */
  get laid(): Set<number> | null {
    return this.greys ? null : this.state.matches;
  }

  get query(): string {
    return this.state.query;
  }

  set query(value: string) {
    this.state.query = value;
  }

  get progress(): number {
    return this.state.progress;
  }

  /** Empties the search, for another PDF. */
  reset(): void {
    this.state.matches = null;
    this.#found = null;
    this.state.query = '';
    this.#lastQuery = '';
    this.#at = null;
    this.#parts.opening.left = null;
    this.#parts.opening.forget();
    this.state.progress = 0;
  }

  /** Forgets the titles and texts, with the PDF they are of. */
  drop(): void {
    this.#index = null;
  }

  /** Searches this index from now on. */
  use(index: SearchIndex): void {
    this.#index = index;
  }

  /** What the query lets through of a new version of the PDF, before it is shown. */
  requery(): void {
    this.#found = this.#index?.query(this.state.query) ?? null;
  }

  /** A key in a text field: the text is the field's own, but Escape empties the search. */
  typed(event: KeyboardEvent): void {
    // Down from the search field: to the pages, at the one the keys stand on.
    if (event.key === 'ArrowDown' && !event.ctrlKey && !event.altKey && !event.metaKey && (event.composedPath()[0] as Element).matches?.('input[type="search"]')
      && this.#parts.selection.keys.enter()) event.preventDefault();
    if (event.key === 'Enter' && (event.composedPath()[0] as Element).matches?.('.search > input')) {
      // Enter does not wait for the typing to pause. Among greyed pages it goes on to the next one found.
      this.run();
      if (this.greys) this.#next(event.shiftKey ? -1 : 1);
      event.preventDefault();
    }
    if (event.key !== 'Escape' || this.state.query === '') return;
    this.state.query = '';
    this.run();
    event.preventDefault();
  }

  /** The page found that Enter went to last. */
  #at: number | null = null;

  /** Goes to the page found after (or before) the one gone to last, else after the top of the view; round the end. */
  #next(direction: 1 | -1): void {
    const found = this.order();
    if (!this.state.matches || found.length === 0) return;
    const top = this.#parts.scroll.topFrame() ?? 0;
    let at = this.#at !== null ? found.indexOf(this.#at) : -1;
    if (at < 0) {
      const after = found.findIndex((index) => index >= top);
      at = (after < 0 ? found.length : after) - (direction === 1 ? 1 : 0);
    }
    this.#at = found[(at + direction + found.length) % found.length];
    this.#parts.navigate.reveal(this.#at, { mark: true, centre: true });
  }

  /** `/` goes to the search box, `F` presents from the overview; false for any other key. */
  key(event: KeyboardEvent): boolean {
    if (event.key === 'f' || event.key === 'F') {
      // The card that has the focus is the page chosen.
      const tile = event.composedPath().find((element) => element instanceof HTMLElement && element.classList.contains('tile')) as HTMLElement | undefined;
      return presentFound(this.#parts, tile ? Number(tile.dataset.frame) : null);
    }
    if (event.key !== '/') return false;
    this.#parts.host.renderRoot.querySelector<HTMLInputElement>('input[type="search"]')?.focus();
    return true;
  }

  /** Empties the search field and puts the cursor into it, for the next search. */
  clear(): void {
    window.clearTimeout(this.#timer);
    this.state.query = '';
    this.run();
    void this.#parts.host.updateComplete.then(() => this.#parts.host.renderRoot.querySelector<HTMLInputElement>('.search > input')?.focus());
  }

  onInput = (event: Event): void => {
    this.state.query = (event.target as HTMLInputElement).value;
    if ((this.#parts.document.model?.tags.length ?? 0) > 0) this.#parts.tags.readWord(event.target as HTMLInputElement);
    clearTimeout(this.#timer);
    this.#timer = window.setTimeout(() => this.run(), 120);
  };

  run(): void {
    clearTimeout(this.#timer);
    const index = this.#index;
    const model = this.#parts.document.model;
    if (!index || !model) return;
    const matches = index.query(this.state.query);
    const before = this.#found;
    const same = matches === null
      ? before === null
      : before !== null && matches.size === before.size && [...matches].every((i) => before.has(i));
    const typed = this.state.query.trim() !== this.#lastQuery;
    this.#lastQuery = this.state.query.trim();
    if (same) return;
    this.#settle(typed, matches);
    this.#found = matches;
    if (typed) {
      this.#at = null;
      this.#parts.opening.forget();
    }
    this.filter();
    this.#tell();
  }

  /** Where the view stands once the result has changed. */
  #settle(typed: boolean, matches: ReadonlySet<number> | null): void {
    if (typed) this.#seeking = false;
    if (typed && matches === null) {
      // The search is emptied: what was found stays in view, among all the others again.
      this.#parts.scroll.keepPlace();
    } else if (typed) {
      // A new query starts at the top with every section open: a folded section must not
      // hide a match. Results that only grow as slide text arrives keep the reader's place.
      this.#parts.folds.openAll();
      if (this.greys) {
        this.#seeking = !this.#toMatch(matches!);
      } else {
        this.#parts.scroll.show(null);
        this.#parts.scroll.toTop();
      }
    } else if (this.greys && this.#seeking && matches) {
      // Nothing was found when the query was typed: the first pages found as the text arrives come into view.
      this.#seeking = !this.#toMatch(matches);
    } else {
      this.#parts.scroll.keepPlace();
    }
  }

  #tell(): void {
    const total = this.#parts.document.model?.frames.length ?? 0;
    this.#parts.host.dispatchEvent(new CustomEvent<FilterDetail>('filter', {
      detail: { query: this.state.query.trim(), count: this.#found ? this.#found.size : total, total, unmatched: this.#parts.host.unmatched },
      bubbles: true, composed: true,
    }));
  }

  /**
   * Among all the pages, greyed ones included, the place stays where a page found is in view;
   * else the first one found after it comes into view, else the last one before it. False
   * while nothing was found yet.
   */
  #toMatch(matches: ReadonlySet<number>): boolean {
    const near = this.#near(matches);
    if (near === null) this.#parts.scroll.keepPlace();
    else this.#parts.scroll.show({ kind: 'frame', id: near, align: 'centre' });
    return matches.size > 0;
  }

  /**
   * The place to keep while pages come or go around it: that of the card the reader was at
   * (the one selected alone, gone to, or enlarged last) where it is in view, else of what is
   * at the top.
   */
  #chosenPlace(): ReturnType<ViewerParts['scroll']['anchorAt']> {
    const root = this.#parts.host.renderRoot as ShadowRoot;
    const view = root.querySelector('.scroller')?.getBoundingClientRect();
    const { selection, opening } = this.#parts;
    const card = (selection.state.selected.size === 1 ? root.querySelector('.tile.selected') : null) ?? root.querySelector('.tile.marked')
      ?? (opening.left === null ? null : root.querySelector(`.tile[data-frame="${opening.left}"]`));
    const seen = (tile: Element | null | undefined): DOMRect | null => {
      const box = tile?.getBoundingClientRect();
      return view && box && box.bottom > view.top && box.top < view.bottom ? box : null;
    };
    // Else the first page found that is in view: among greyed pages, or once they are gone, it is what the reader looks at.
    const found = this.state.matches ? [...root.querySelectorAll('.tile:not(.dim)')].find((tile) => seen(tile)) : null;
    const box = seen(card) ?? seen(found);
    if (view && box) return this.#parts.scroll.anchorAt(Math.max(0, box.top - view.top) + 1, box.left + 1);
    // No page found in view: the next one after the place, else the last one before it.
    const near = this.#near(this.state.matches);
    return near === null ? this.#parts.scroll.anchorAt(0) : { kind: 'frame', id: near, align: 'centre' };
  }

  /** The page found that follows what is in view, else the last one before it; null where one is in view, or none was found. */
  #near(matches: ReadonlySet<number> | null): number | null {
    const { scroll, view } = this.#parts;
    if (!matches || matches.size === 0) return null;
    const first = scroll.topFrame() ?? 0;
    const last = scroll.anchorAt(Math.max(0, view.state.viewHeight - 1));
    // A heading at the lower edge: the pages before it are in view.
    const end = !last ? first : last.kind === 'frame' ? last.id : Math.max(first, this.#parts.document.model!.headings[last.id].frameIndex - 1);
    const found = [...matches].sort((a, b) => a - b);
    if (found.some((index) => index >= first && index <= end)) return null;
    return found.find((index) => index > end) ?? found[found.length - 1];
  }

  /** The reader chose what becomes of the pages not found: what is at the top stays there. */
  treat(unmatched: FilterDetail['unmatched']): void {
    if (unmatched === this.#parts.host.unmatched) return;
    this.#parts.scroll.show(this.#chosenPlace());
    this.#parts.host.unmatched = unmatched;
    this.#parts.settings.unmatched(unmatched);
    if (this.state.matches) this.#tell();
  }

  filter(): boolean {
    let shown = this.#found;
    if (this.#parts.host.relatedOnly && this.#parts.selection.state.selected.size > 0) {
      const circle = new Set([...this.#parts.selection.state.selected, ...this.#parts.selection.relations.to, ...this.#parts.selection.relations.from]);
      if (shown) for (const index of circle) if (!shown.has(index)) circle.delete(index);
      shown = circle;
    }
    const through = throughFilters(shown, this.#parts.extensions.filters());
    this.#emptyNote = through.empty;
    shown = through.shown as Set<number> | null;
    const before = this.state.matches;
    const same = shown === null
      ? before === null
      : before !== null && shown.size === before.size && [...shown].every((i) => before.has(i));
    if (same) return false;
    this.state.matches = shown;
    // A filter that no longer lets the page through where the talk stood ends that place.
    this.#parts.opening.forget(shown);
    return true;
  }

  /** Frames that stepping in the lightbox moves through: the matches; with `laid`, those the grid holds. */
  order(laid = false): number[] {
    const model = this.#parts.document.model;
    if (!model) return [];
    const through = laid ? this.laid : this.state.matches;
    const order: number[] = [];
    for (const frame of model.frames) if (!through || through.has(frame.index)) order.push(frame.index);
    return order;
  }

  /** Why the grid is empty. */
  emptyWords(): string {
    const query = this.state.query.trim();
    if (query === '') return this.#emptyNote ?? `No page shown.`;
    return `No page matches “${query}”.${this.state.progress < 1 ? ' The text is still being read.' : ''}`;
  }

  /** The count in the search box: of the pages that the query and the filters let through. */
  status(): string {
    const model = this.#parts.document.model;
    return model ? searchStatus({
      total: model.frames.length, found: this.state.matches?.size ?? null, short: this.short,
      read: this.state.progress, checking: this.#parts.previews.state.checking,
    }) : '';
  }

  /** Little room in the box: on a phone, and where it gave room to the words of the buttons. */
  get short(): boolean {
    return this.#parts.view.state.narrow || this.#parts.toolbar.state.squeezed;
  }

  /**
   * What the search box says aloud, unseen: that no page matches where the grid keeps its pages or headings and so does
   * not say it, and the count of a filter without a query or one that narrows it.
   */
  said(): string {
    const { matches } = this.state;
    const total = this.#parts.document.model?.frames.length;
    if (!matches || total === undefined) return '';
    if (matches.size === 0) return this.#parts.view.layout?.rows.length === 0 ? '' : this.emptyWords();
    return this.#found?.size === matches.size ? '' : `${matches.size} of ${total} pages shown`;
  }
}
