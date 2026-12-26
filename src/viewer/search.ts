/*
 * The search: the query, which slides it and the filters let through, and what the search box
 * says about it.
 */
import { html, type ReactiveController, type TemplateResult } from 'lit';
import { SearchIndex } from '../core/search.js';
import type { FilterDetail } from './details.js';
import { throughFilters } from './filters.js';
import { searchStatus } from './panels.js';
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
    if (event.key !== 'Escape' || this.state.query === '') return;
    this.state.query = '';
    this.run();
    event.preventDefault();
  }

  /** `/` goes to the search box; false for any other key. */
  key(event: KeyboardEvent): boolean {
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
    if (typed && matches === null) {
      // The search is emptied: what was found stays in view, among all the others again.
      this.#parts.scroll.keepPlace();
    } else if (typed) {
      // A new query starts at the top with every section open: a folded section must not
      // hide a match. Results that only grow as slide text arrives keep the reader's place.
      this.#parts.folds.openAll();
      this.#parts.scroll.show(null);
      this.#parts.scroll.toTop();
    } else {
      this.#parts.scroll.keepPlace();
    }
    this.#found = matches;
    this.filter();
    const count = matches ? matches.size : model.frames.length;
    this.#parts.host.dispatchEvent(new CustomEvent<FilterDetail>('filter', {
      detail: { query: this.state.query.trim(), count, total: model.frames.length },
      bubbles: true, composed: true,
    }));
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
    return true;
  }

  /** Frames that stepping in the lightbox moves through: those shown in the grid. */
  order(): number[] {
    const model = this.#parts.document.model;
    if (!model) return [];
    const order: number[] = [];
    for (const frame of model.frames) if (!this.state.matches || this.state.matches.has(frame.index)) order.push(frame.index);
    return order;
  }

  /** Why the grid is empty. */
  emptyWords(): string | TemplateResult {
    const query = this.state.query.trim();
    if (query === '') {
      if (this.#emptyNote !== null) return this.#emptyNote;
    }
    return html`No page matches “${query}”.
      ${this.state.progress < 1 ? ' The text is still being read.' : ''}`;
  }

  status(): string {
    const model = this.#parts.document.model;
    return model ? searchStatus({
      total: model.frames.length, found: this.#found?.size ?? null, narrow: this.#parts.view.state.narrow,
      read: this.state.progress, checking: this.#parts.previews.state.checking,
    }) : '';
  }
}
