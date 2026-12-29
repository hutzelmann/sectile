/*
 * The tags of a deck: the button and its panel of chips, the list under the search box while a
 * word begins with #, and the pins. The query text stays the one filter.
 */
import { html, nothing, type TemplateResult } from 'lit';
import { framesUnder, type DocumentModel, type Heading } from '../core/model.js';
import { addTagTerm, removeTagTerms, tagState } from '../core/query.js';
import type { SearchIndex } from '../core/search.js';
import type { Tag } from '../core/tags.js';
import { icons } from './icons.js';
import { drawn, type ViewerParts } from './parts.js';
import { renderTagList, renderTagPanel, type TagList } from './tagpanel.js';
import { tagStyle } from './tagstyle.js';

export class Tags {
  readonly #parts: ViewerParts;
  readonly state: {
    /** The list of tags under the search box while a word that begins with # is typed. */
    list: TagList | null;
    /** Pinned tags: their slides carry an edge in the tag's colour. For this deck and visit only. */
    pins: ReadonlySet<string>;
  };

  constructor(parts: ViewerParts) {
    this.#parts = parts;
    this.state = drawn(parts, { list: null as TagList | null, pins: new Set<string>() as ReadonlySet<string> });
  }

  /** A new PDF: no list, no pins. */
  reset(): void {
    this.state.list = null;
    this.state.pins = new Set();
  }

  /** A new version of the PDF: pins stay, but only on tags it still has. */
  adopt(model: DocumentModel): void {
    const keys = new Set(model.tags.map((tag) => tag.key));
    const { pins } = this.state;
    if ([...pins].some((key) => !keys.has(key))) this.state.pins = new Set([...pins].filter((key) => keys.has(key)));
  }

  /**
   * The edge along the bottom of a card or pile with pinned tags: a segment per pinned tag
   * among these, in the order of the deck's tags, at most three.
   */
  pinEdge(keys: Iterable<string>): TemplateResult | typeof nothing {
    const all = this.#parts.extensions.allTags();
    if ((this.state.pins.size === 0 && !all) || !this.#parts.document.model) return nothing;
    const carried = new Set(keys);
    const pinned = this.#parts.document.model.tags.filter((tag) => (all || this.state.pins.has(tag.key)) && carried.has(tag.key)).slice(0, 3);
    if (pinned.length === 0) return nothing;
    return html`<span class="pin-edge" data-testid="pin-edge" data-tags=${pinned.map((tag) => tag.key).join(' ')}
      aria-hidden="true">${pinned.map((tag) => html`<i style=${tagStyle(tag.key)}></i>`)}</span>`;
  }

  /** The keys of the tags the slides of a pile carry. */
  pileTags(heading: Heading): Set<string> {
    const keys = new Set<string>();
    if (this.state.pins.size > 0 || this.#parts.extensions.allTags()) for (const frame of framesUnder(heading)) for (const key of frame.tags) keys.add(key);
    return keys;
  }

  /** The tag button beside the search box, with the number of tags in the query or pinned. */
  button(model: DocumentModel): TemplateResult {
    const parsed = this.#parts.search.index?.parse(this.#parts.search.query) ?? null;
    const active = model.tags.filter((tag) => this.state.pins.has(tag.key) || (parsed !== null && tagState(parsed, tag.key) !== null)).length;
    const name = `Tags${active > 0 ? `: ${active} in use` : ''}`;
    return html`
      <button class="tool ${active > 0 ? 'counted' : ''}" data-testid="tags-toggle" aria-label=${name} title=${name}
        aria-expanded=${this.#parts.panels.state.tags ? 'true' : 'false'}
        @click=${() => this.#parts.panels.show('tags')}>${icons.tag}<span class="word">Tags</span>${active > 0
          ? html`<span class="count" data-testid="tags-count">${active}</span>` : nothing}</button>`;
  }

  /**
   * A click on a chip: a tag in the query goes, with all its terms; any other is added, or
   * left out with Alt. The query text stays the one filter.
   */
  #chip(tag: Tag, leaveOut: boolean): void {
    const index = this.#parts.search.index;
    if (!index) return;
    const state = tagState(index.parse(this.#parts.search.query), tag.key);
    this.#parts.search.query = state ? removeTagTerms(this.#parts.search.query, tag.key) : addTagTerm(this.#parts.search.query, tag.key, leaveOut);
    this.#parts.search.run();
    this.#parts.panels.uncover();
  }

  /** Opens, narrows or closes the tag list for the word at the caret. */
  readWord(input: HTMLInputElement): void {
    const value = input.value;
    const caret = input.selectionStart ?? value.length;
    const start = value.lastIndexOf(' ', caret - 1) + 1;
    const space = value.indexOf(' ', caret);
    const end = space < 0 ? value.length : space;
    const word = /^(-?)#(\S*)$/.exec(value.slice(start, end));
    if (!word || this.#entries(word[2]).length === 0) {
      if (this.state.list) this.state.list = null;
      return;
    }
    const same = this.state.list && this.state.list.start === start && this.state.list.typed === word[2];
    this.state.list = { start, end, minus: word[1] === '-', typed: word[2], highlight: same ? this.state.list!.highlight : 0 };
  }

  /** The tags whose key or label begins with what was typed after the #, in the deck's order. */
  #entries(typed: string): Tag[] {
    const begins = typed.toLowerCase();
    return (this.#parts.document.model?.tags ?? []).filter((tag) => tag.key.startsWith(begins) || tag.label.toLowerCase().startsWith(begins));
  }

  onCaret = (event: Event): void => {
    if (event instanceof KeyboardEvent && !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    this.readWord(event.target as HTMLInputElement);
  };

  /** Arrow keys, Enter and Escape for the tag list while it is open. */
  onListKey = (event: KeyboardEvent): void => {
    const list = this.state.list;
    if (!list) return;
    const entries = this.#entries(list.typed);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const step = event.key === 'ArrowDown' ? 1 : -1;
      this.state.list = { ...list, highlight: (list.highlight + step + entries.length) % entries.length };
    } else if (event.key === 'Enter') {
      const tag = entries[list.highlight];
      if (tag) this.#pick(tag, event.target as HTMLInputElement);
    } else if (event.key === 'Escape') {
      // The list closes; the query stays. The next Escape clears the search, as before.
      this.state.list = null;
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  };

  /** Puts `#key ` (or `-#key `) in place of the word being typed. */
  #pick(tag: Tag, input: HTMLInputElement | null): void {
    const list = this.state.list;
    if (!list) return;
    const term = `${list.minus ? '-' : ''}#${tag.key} `;
    const before = this.#parts.search.query.slice(0, list.start);
    const after = this.#parts.search.query.slice(list.end).replace(/^ +/, '');
    this.#parts.search.query = before + term + after;
    this.state.list = null;
    this.#parts.search.run();
    const caret = before.length + term.length;
    void this.#parts.host.updateComplete.then(() => {
      const field = input ?? this.#parts.host.renderRoot.querySelector<HTMLInputElement>('.search > input');
      if (!field) return;
      field.value = this.#parts.search.query;
      field.focus();
      field.setSelectionRange(caret, caret);
    });
  }

  #togglePin(key: string): void {
    const pins = new Set(this.state.pins);
    if (pins.has(key)) pins.delete(key);
    else pins.add(key);
    this.state.pins = pins;
  }

  #totalsMemo: { model: DocumentModel; totals: Map<string, number> } | null = null;

  /** The frames that carry each tag: the largest count its chip can show. */
  #totals(model: DocumentModel): Map<string, number> {
    if (this.#totalsMemo?.model === model) return this.#totalsMemo.totals;
    const totals = new Map<string, number>();
    for (const frame of model.frames) for (const key of frame.tags) totals.set(key, (totals.get(key) ?? 0) + 1);
    this.#totalsMemo = { model, totals };
    return totals;
  }

  #countsMemo: { index: SearchIndex; query: string; progress: number; counts: Map<string, number> } | null = null;

  /** What each chip counts under the current query, kept until query or slide text change. */
  #counts(): Map<string, number> {
    const index = this.#parts.search.index;
    if (!index) return new Map();
    const memo = this.#countsMemo;
    if (memo && memo.index === index && memo.query === this.#parts.search.query && memo.progress === this.#parts.search.progress) return memo.counts;
    const counts = index.tagCounts(this.#parts.search.query);
    this.#countsMemo = { index, query: this.#parts.search.query, progress: this.#parts.search.progress, counts };
    return counts;
  }

  list(model: DocumentModel, list: TagList): TemplateResult {
    // Counted against the query without the word being typed: what picking an entry gives.
    const rest = `${this.#parts.search.query.slice(0, list.start)} ${this.#parts.search.query.slice(list.end)}`;
    return renderTagList({
      model, list, entries: this.#entries(list.typed), counts: this.#parts.search.index?.tagCounts(rest) ?? new Map<string, number>(),
      pick: (tag) => this.#pick(tag, null),
    });
  }

  panel(model: DocumentModel): TemplateResult {
    return renderTagPanel({
      model, counts: this.#counts(), totals: this.#totals(model), parsed: this.#parts.search.index?.parse(this.#parts.search.query) ?? null,
      pins: this.state.pins, feet: this.#parts.extensions.tags().filter(({ part }) => part.foot).map(({ ext }) => ext.id), add: this.#parts.extensions.tagWays(), chip: (tag, leaveOut) => this.#chip(tag, leaveOut), pin: (key) => this.#togglePin(key),
      close: () => { this.#parts.panels.state.tags = false; },
    });
  }
}
