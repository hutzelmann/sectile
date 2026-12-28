/*
 * The selected slides: clicks and keys as in a file manager, the panel with their range and
 * the links between slides.
 */
import { html, nothing, type TemplateResult } from 'lit';
import type { TileSpec } from '../core/layout.js';
import { LinkGraph, NO_RELATIONS, type Relations } from '../core/links.js';
import { cardWord, findFrame } from '../core/model.js';
import { clickSelection, formatByPdf, formatRanges, parseRanges } from '../core/selection.js';
import { legacyCopy } from './clipboard.js';
import { GridKeys } from './gridkeys.js';
import { LongPress } from './longpress.js';
import type { SelectionDetail } from './details.js';
import { icons } from './icons.js';
import { drawn, type ViewerParts } from './parts.js';
import { renderSelectionPanel } from './selectionpanel.js';
import { readStoredFlag, storeFlag } from './util.js';

const HINT_STORAGE_KEY = 'sectile.hold-hint';

export class SlideSelection {
  readonly #parts: ViewerParts;
  readonly state: {
    /** Indices of the selected frames. */
    selected: ReadonlySet<number>;
    /** Number of links between slides found so far; grows while the PDF is read. */
    links: number;
  };
  #graph = new LinkGraph();
  /** Relations of the selected slides to the rest of the deck. */
  #relations: Relations = NO_RELATIONS;
  #relationCursor = { to: -1, from: -1 };
  /** Where a Shift click extends the selection from. */
  #anchor: number | null = null;
  /** The slide selected or moved to last: where the keys move the selection from. */
  #last: number | null = null;
  /** Kind of the last pointer that went down in the grid: a finger opens, a mouse selects. */
  #pointer = 'mouse';

  constructor(parts: ViewerParts) {
    this.#parts = parts;
    this.state = drawn(parts, {
      selected: new Set<number>() as ReadonlySet<number>,
      links: 0,
    });
    this.keys = new GridKeys(parts, this);
  }

  get relations(): Relations {
    return this.#relations;
  }

  /** A new PDF: nothing selected, no links. */
  reset(): void {
    this.state.selected = new Set();
    this.#anchor = null;
    this.#last = null;
    this.keys.reset();
    this.#graph = new LinkGraph();
    this.state.links = 0;
  }

  /**
   * A new version of the PDF: links and selection go along with their slides. `move` gives a
   * slide's new index, or -1. Returns what to call once the new version is in place.
   */
  adopt(move: (index: number) => number): () => void {
    const before = this.text;
    const graph = new LinkGraph();
    for (const [from, to] of this.#graph.edges()) if (move(from) >= 0 && move(to) >= 0) graph.add(move(from), move(to));
    this.#graph = graph;
    this.state.links = graph.size;
    const kept = (index: number | null): number | null => (index !== null && move(index) >= 0 ? move(index) : null);
    this.state.selected = new Set([...this.state.selected].map(move).filter((index) => index >= 0));
    this.#anchor = kept(this.#anchor);
    this.#last = kept(this.#last);
    this.keys.adopt(move);
    return () => { if (this.text !== before) this.#announce(); };
  }

  /** A link from one slide to another, found while the PDF is read; drawn after `countLinks`. */
  addLink(from: number, to: number): void {
    this.#graph.add(from, to);
  }

  countLinks(): void {
    this.state.links = this.#graph.size;
  }

  /** The relations of the present selection, anew. */
  relate(): void {
    this.#relations = this.state.selected.size > 0 ? this.#graph.related(this.state.selected) : NO_RELATIONS;
    if (this.#parts.document.model) this.hint();
    this.#relationCursor = { to: -1, from: -1 };
  }

  linksOf(pageLabel: string): { to: string[]; from: string[] } {
    const model = this.#parts.document.model;
    const frame = model ? findFrame(model, pageLabel) : null;
    if (!model || !frame) return { to: [], from: [] };
    const label = (index: number) => model.frames[index].name;
    return { to: this.#graph.targets(frame.index).map(label), from: this.#graph.sources(frame.index).map(label) };
  }

  /** The selected slides as text with ranges of page labels. */
  get text(): string {
    const model = this.#parts.document.model;
    return model ? formatRanges(model.frames.map((frame) => frame.name), this.state.selected) : '';
  }

  /** What the panel shows and "Copy" gives: the range, and in an overview of several PDFs each PDF by its name. */
  get #said(): string {
    const model = this.#parts.document.model;
    return model ? formatByPdf(model.sources, model.frames, this.state.selected) : '';
  }

  /** Selects the slides named by a range text; an empty text clears the selection. */
  select(text: string): void {
    const model = this.#parts.document.model;
    if (model) this.set(parseRanges(text, model.frames.map((frame) => frame.name)), null);
  }

  /** A pointer went down in the grid; `hold`: a finger that rests there may select. */
  pointerDown(event: PointerEvent, hold: boolean): void {
    this.#pointer = event.pointerType || 'mouse';
    // While an extension has a tap select, a long press has nothing to add.
    this.press.down(event, hold && !this.#parts.extensions.tapSelects());
  }

  /** A finger held on a page selects it, so that its number can be copied; further taps then add pages or take them out. */
  readonly press = new LongPress((frame) => {
    if (this.state.selected.has(frame)) return;
    const before = { selected: new Set(this.state.selected), anchor: this.#anchor, panelOpen: this.#parts.panels.state.selection };
    // The panel says what is selected, copies it and ends it: shown with the first page, not kept as the reader's choice.
    if (this.state.selected.size === 0) this.#parts.panels.state.selection = true;
    this.#clickSelect(frame, true, false);
    navigator.vibrate?.(10);
    // The hint has done its work, and a tap no longer enlarges.
    if (this.#parts.panels.state.note.startsWith('Tap a ')) this.#parts.panels.say('');
    // A finger that goes on to scroll was not selecting: as it was before.
    return () => {
      this.#parts.panels.state.selection = before.panelOpen;
      this.set(before.selected, before.anchor);
    };
  });

  /** The browser's menu for a long press, over a page held by a finger. */
  contextMenu(event: Event): void {
    this.press.menu(event, this.#pointer === 'touch' && !this.#parts.extensions.tapSelects());
  }

  /**
   * Says once how a page is enlarged and selected, which nothing on the page shows: where a finger points when a
   * PDF is shown, and to a mouse with its first click (`clicked`), which selected where it may have meant to enlarge.
   * That click may be half of a double click, and who double-clicks knows it: said once the click has stayed alone.
   */
  hint(clicked = false): void {
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    if (readStoredFlag(HINT_STORAGE_KEY) || coarse === clicked || this.#parts.extensions.tapSelects()) return;
    const word = cardWord(this.#parts.host.model);
    const say = () => {
      storeFlag(HINT_STORAGE_KEY, true);
      this.#parts.panels.say(coarse ? `Tap a ${word} to enlarge it. Press and hold to select it.` : `Double-click a ${word} to enlarge it. ? shows the keys.`);
    };
    clearTimeout(this.#hintTimer);
    // Later, it takes the place of no newer note: the next click says it then.
    if (clicked) this.#hintTimer = window.setTimeout(() => { if (this.#parts.panels.state.note === '') say(); }, 500);
    else say();
  }

  #hintTimer = 0;

  /** A page is enlarged, by whatever way: the line that says how goes, and never comes to a mouse that has done it once. */
  enlarged(): void {
    clearTimeout(this.#hintTimer);
    if (!window.matchMedia?.('(pointer: coarse)').matches) storeFlag(HINT_STORAGE_KEY, true);
    if (this.#parts.panels.state.note.startsWith('Double-click a ')) this.#parts.panels.say('');
  }

  doubleClick(tile: TileSpec): void {
    if (this.#pointer === 'touch') return;
    // Its first click selected this slide alone: looking at a slide does not undo a selection of several.
    if (this.#before) this.set(this.#before.selected, this.#before.anchor);
    this.#before = null;
    this.#parts.opening.activate(tile);
  }

  /**
   * The keys of the grid that belong to the selection: select all, copy, move and open.
   * Returns true when the key was one of them.
   */
  key(event: KeyboardEvent): boolean {
    if ((event.key === 'a' || event.key === 'A') && (event.ctrlKey || event.metaKey) && !event.altKey && this.#parts.document.model) {
      // Select everything, as in a file manager; under a search what it found, however the rest is shown.
      this.set(new Set(this.#parts.search.order()), this.#anchor);
      return true;
    }
    const scroller = this.#parts.host.renderRoot.querySelector('.scroller');
    if (scroller === null || !event.composedPath().includes(scroller)) return false;
    if (this.#copies(event)) {
      void this.#copy();
      return true;
    }
    // In the grid the arrows go from page to page, and Tab keeps to one page.
    return this.keys.key(event, scroller);
  }

  /** Ctrl+C with pages selected and nothing marked as text: it copies the selection as its range. */
  #copies(event: KeyboardEvent): boolean {
    if (event.key.toLowerCase() !== 'c' || !event.ctrlKey || event.shiftKey || event.altKey || this.state.selected.size === 0) return false;
    return (this.#parts.host.ownerDocument.defaultView?.getSelection()?.toString() ?? '') === '';
  }

  /** The keys of the grid, which go from page to page. */
  readonly keys: GridKeys;

  /** The button of the toolbar, while slides are selected. */
  button(): TemplateResult | typeof nothing {
    const { size } = this.state.selected;
    // A narrow viewer has the strip below the grid instead, which is there as long as pages are selected.
    return size > 0 && !this.#parts.view.state.narrow ? html`
            <button class="tool counted" data-testid="selection-toggle" aria-expanded=${this.#parts.panels.state.selection ? 'true' : 'false'}
              aria-label="Selection: ${size} ${cardWord(this.#parts.host.model)}${size === 1 ? '' : 's'}"
              title="${size} ${cardWord(this.#parts.host.model)}${size === 1 ? '' : 's'} selected: show or hide the panel"
              @click=${() => this.#parts.panels.show('selection')}>${icons.selection}<span class="count">${size}</span></button>` : nothing;
  }

  #toggleRelated(): void {
    this.#parts.host.relatedOnly = !this.#parts.host.relatedOnly;
    // Keep the selection in view while the grid shrinks or grows around it.
    if (this.state.selected.size > 0) {
      this.#parts.scroll.show({ kind: 'frame', id: Math.min(...this.state.selected), align: this.#parts.host.relatedOnly ? 'reveal' : 'centre' });
      if (this.#parts.host.relatedOnly) this.#parts.scroll.toTop();
    }
  }

  /** A click on a card: selects, as in a file manager. A finger tap opens instead. */
  click(event: MouseEvent, tile: TileSpec): void {
    if (this.#pointer === 'touch') {
      // The lift after a long press: the page is selected already.
      if (this.press.took(tile.frame.index)) return;
      // While an extension says so, or pages are selected, a tap selects or deselects; else it enlarges.
      if (this.#parts.extensions.tapSelects() || this.state.selected.size > 0) this.#clickSelect(tile.frame.index, true, false);
      else this.#parts.opening.activate(tile);
      return;
    }
    // The second click of a double click changes nothing more; the slide then opens.
    if (event.detail > 1 && !event.ctrlKey && !event.metaKey && !event.shiftKey) return;
    const plain = !event.ctrlKey && !event.metaKey && !event.shiftKey;
    // The page clicked is where the keys go on from, also where the click itself did not move the focus (with Shift).
    (event.currentTarget as HTMLElement | null)?.focus({ preventScroll: true });
    this.#before = plain && this.state.selected.size > 1 ? { selected: new Set(this.state.selected), anchor: this.#anchor } : null;
    this.#clickSelect(tile.frame.index, event.ctrlKey || event.metaKey, event.shiftKey);
    this.hint(plain);
  }

  onTileKey(event: KeyboardEvent, tile: TileSpec): void {
    if (event.altKey || event.metaKey) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      this.#parts.opening.activate(tile);
    } else if (event.key === ' ') {
      // Space selects without leaving the keyboard: alone it toggles, with Shift it extends.
      event.preventDefault();
      this.#clickSelect(tile.frame.index, !event.shiftKey, event.shiftKey);
    }
  }

  /** A selection of several slides as it was before a plain click, which may be the first of a double click. */
  #before: { selected: Set<number>; anchor: number | null } | null = null;

  #clickSelect(frameIndex: number, toggle: boolean, extend: boolean): void {
    const next = clickSelection(this.state.selected, this.#anchor, frameIndex, { toggle, extend }, this.#parts.search.order(true));
    this.set(next.selected, next.anchor);
    this.#last = frameIndex;
  }

  /**
   * The slide the keys go on from while the grid itself has the focus: the one selected last, else the
   * anchor of a range, else the first selected slide. Null without a selection.
   */
  cursor(): number | null {
    if (this.state.selected.size === 0) return null;
    const layout = this.#parts.view.layout;
    const shown = (index: number | null): index is number => index !== null && !!layout && layout.rowOfFrame[index] >= 0;
    if (shown(this.#last)) return this.#last;
    if (shown(this.#anchor) && this.state.selected.has(this.#anchor)) return this.#anchor;
    return [...this.state.selected].sort((a, b) => a - b).find(shown) ?? null;
  }

  /** Shift with a key that moves: everything from where the selection began (else `from`) up to `target`, among `order`. */
  extendTo(from: number, target: number, order: number[]): void {
    const anchor = this.#anchor !== null && order.includes(this.#anchor) ? this.#anchor : from;
    const next = clickSelection(this.state.selected, anchor, target, { toggle: false, extend: true }, order);
    this.set(next.selected, next.anchor);
    this.#last = target;
  }

  get size(): number {
    return this.state.selected.size;
  }

  set(selected: Set<number>, anchor: number | null): void {
    this.#anchor = anchor;
    this.#last = anchor;
    const same = selected.size === this.state.selected.size && [...selected].every((index) => this.state.selected.has(index));
    if (same) return;
    this.state.selected = selected;
    // Without a selection there is nothing to be related to.
    if (selected.size === 0 && this.#parts.host.relatedOnly) this.#parts.host.relatedOnly = false;
    // The mark of a slide reached by link has done its work once the reader starts selecting.
    this.#parts.navigate.unmark();
    this.#announce();
  }

  /** Takes a selection that was not made by a click: no anchor, nobody told. */
  replace(selected: Set<number>): boolean {
    const same = selected.size === this.state.selected.size && [...selected].every((index) => this.state.selected.has(index));
    if (same) return false;
    this.state.selected = selected;
    this.#anchor = null;
    this.#last = null;
    return true;
  }

  /** A single selected slide follows the reader to the slide they left the lightbox on. */
  followTo(frame: number): void {
    if (this.state.selected.size === 1 && !this.state.selected.has(frame)) this.set(new Set([frame]), frame);
  }

  /** Tells the address and the host page which slides are selected now. */
  #announce(): void {
    const model = this.#parts.document.model;
    if (!model) return;
    const frames = [...this.state.selected].sort((a, b) => a - b);
    if (this.#parts.host.deepLinks) this.#parts.address.write({ selection: formatRanges(model.frames.map((f) => f.name), frames, ',') });
    this.#parts.host.dispatchEvent(new CustomEvent<SelectionDetail>('selectionchange', {
      detail: {
        labels: frames.map((index) => model.frames[index].name), text: this.text, frames,
      },
      bubbles: true, composed: true,
    }));
  }

  /**
   * A click on "links to" or "linked from": goes to the next of those slides, round and
   * round. With Shift they all join the selection instead.
   */
  #follow(kind: 'to' | 'from', select: boolean): void {
    const frames = [...this.#relations[kind]].sort((a, b) => a - b);
    if (frames.length === 0) return;
    if (select) {
      this.set(new Set([...this.state.selected, ...frames]), this.#anchor);
      return;
    }
    const next = (this.#relationCursor[kind] + 1) % frames.length;
    this.#parts.navigate.reveal(frames[next], { centre: true });
    // The cursor is reset whenever the relations are worked out anew; set it after that.
    void this.#parts.host.updateComplete.then(() => { this.#relationCursor[kind] = next; });
  }

  async #copy(): Promise<void> {
    const text = this.#said;
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      copied = legacyCopy(text, document.body);
    }
    this.#parts.panels.say(copied ? `Copied the ${cardWord(this.#parts.host.model)} numbers: ${text}` : text);
  }

  /** Escape drops the selection, once no menu and no panel is open; false when there is none or for any other key. */
  escape(event: KeyboardEvent): boolean {
    if (event.key !== 'Escape' || this.state.selected.size === 0) return false;
    this.set(new Set(), null);
    return true;
  }

  /**
   * What is selected, with the ways to copy and to end it. In a narrow viewer a strip below the
   * grid (`strip`), where it lies over no page; else the panel at the top of the grid, while it is open.
   */
  panel(strip: boolean): TemplateResult | typeof nothing {
    const shown = this.state.selected.size > 0 && this.#parts.host.model !== null && strip === this.#parts.view.state.narrow && (strip || this.#parts.panels.state.selection);
    if (!shown) return nothing;
    return renderSelectionPanel({
      strip,
      word: cardWord(this.#parts.host.model), size: this.state.selected.size, text: this.#said, relations: this.#relations, relatedOnly: this.#parts.host.relatedOnly,
      clear: () => this.set(new Set(), null), copy: () => void this.#copy(),
      follow: (kind, select) => this.#follow(kind, select), toggleRelated: () => this.#toggleRelated(),
    });
  }
}
