/*
 * The selected slides: clicks and keys as in a file manager, the panel with their range and
 * the links between slides.
 */
import { html, nothing, type TemplateResult } from 'lit';
import type { TileSpec } from '../core/layout.js';
import { LinkGraph, NO_RELATIONS, type Relations } from '../core/links.js';
import { cardWord, chapterOf, findFrame, type Heading } from '../core/model.js';
import { clickSelection, formatRanges, moveTarget, parseRanges, type SelectionGround, type SelectionMove } from '../core/selection.js';
import { legacyCopy } from './clipboard.js';
import type { SelectionDetail } from './details.js';
import { icons } from './icons.js';
import { drawn, type ViewerParts } from './parts.js';
import { renderSelectionPanel } from './selectionpanel.js';
import { readStoredFlag, selectionMoveOf, storeFlag } from './util.js';

const SELECTION_STORAGE_KEY = 'sectile.selection';

export class SlideSelection {
  readonly #parts: ViewerParts;
  readonly state: {
    /** Indices of the selected frames. */
    selected: ReadonlySet<number>;
    /** Whether the panel with the selected range is shown; the toolbar button toggles it. */
    panelOpen: boolean;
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
      // Closed until the reader opens it: a click on a slide brings up the toolbar button only.
      panelOpen: readStoredFlag(SELECTION_STORAGE_KEY) ?? false,
      links: 0,
    });
  }

  get relations(): Relations {
    return this.#relations;
  }

  /** A new PDF: nothing selected, no links. */
  reset(): void {
    this.state.selected = new Set();
    this.#anchor = null;
    this.#last = null;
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

  /** Selects the slides named by a range text; an empty text clears the selection. */
  select(text: string): void {
    const model = this.#parts.document.model;
    if (model) this.set(parseRanges(text, model.frames.map((frame) => frame.name)), null);
  }

  pointerDown(event: PointerEvent): void {
    this.#pointer = event.pointerType || 'mouse';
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
      // Select everything that is shown, as in a file manager.
      this.set(new Set(this.#parts.search.order()), this.#anchor);
      return true;
    }
    // With slides selected, in the grid: the keys of a file manager move the selection.
    const scroller = this.#parts.host.renderRoot.querySelector('.scroller');
    const inGrid = scroller !== null && event.composedPath().includes(scroller);
    if (!inGrid || this.state.selected.size === 0 || event.metaKey || event.altKey) return false;
    return this.#gridKey(event, scroller);
  }

  /** The keys that work on a selection while the grid has the focus. */
  #gridKey(event: KeyboardEvent, scroller: Element): boolean {
    if ((event.key === 'c' || event.key === 'C') && event.ctrlKey && !event.shiftKey
      && (this.#parts.host.ownerDocument.defaultView?.getSelection()?.toString() ?? '') === '') {
      // Nothing marked as text: Ctrl+C copies the selection as its range.
      void this.#copy();
      return true;
    }
    const move = selectionMoveOf(event);
    if (move) {
      // Also at the end of the grid the key is the selection's: the grid does not scroll away.
      this.#move(move, event.shiftKey);
      return true;
    }
    if (event.key !== 'Enter' || event.ctrlKey || event.shiftKey || event.composedPath()[0] !== scroller) return false;
    return this.#openAtCursor();
  }

  /** The grid itself has the focus, no slide: opens the slide the keys stand on. */
  #openAtCursor(): boolean {
    const at = this.#cursor;
    const frame = at === null ? null : this.#parts.document.model?.frames[at];
    if (!frame) return false;
    this.#parts.opening.activate({ frame, step: frame.pages.length - 1, whole: true });
    return true;
  }

  /** The button of the toolbar, while slides are selected. */
  button(): TemplateResult | typeof nothing {
    const { size } = this.state.selected;
    return size > 0 ? html`
            <button class="tool counted" data-testid="selection-toggle" aria-expanded=${this.state.panelOpen ? 'true' : 'false'}
              aria-label="Selection: ${size} ${cardWord(this.#parts.host.model)}${size === 1 ? '' : 's'}"
              title="${size} ${cardWord(this.#parts.host.model)}${size === 1 ? '' : 's'} selected: show or hide the panel"
              @click=${() => this.#togglePanel()}>${icons.selection}<span class="count">${size}</span></button>` : nothing;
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
      // While an extension says so, a tap selects; else it enlarges.
      if (this.#parts.extensions.tapSelects()) this.#clickSelect(tile.frame.index, true, false);
      else this.#parts.opening.activate(tile);
      return;
    }
    // The second click of a double click changes nothing more; the slide then opens.
    if (event.detail > 1 && !event.ctrlKey && !event.metaKey && !event.shiftKey) return;
    const plain = !event.ctrlKey && !event.metaKey && !event.shiftKey;
    this.#before = plain && this.state.selected.size > 1 ? { selected: new Set(this.state.selected), anchor: this.#anchor } : null;
    this.#clickSelect(tile.frame.index, event.ctrlKey || event.metaKey, event.shiftKey);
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
    const next = clickSelection(this.state.selected, this.#anchor, frameIndex, { toggle, extend }, this.#parts.search.order());
    this.set(next.selected, next.anchor);
    this.#last = frameIndex;
  }

  /**
   * The slide the keys move the selection from: the one selected or moved to last, else the
   * anchor of a range, else the first selected slide. Null without a selection.
   */
  get #cursor(): number | null {
    if (this.state.selected.size === 0) return null;
    const layout = this.#parts.view.layout;
    const shown = (index: number | null): index is number => index !== null && !!layout && layout.rowOfFrame[index] >= 0;
    if (shown(this.#last)) return this.#last;
    if (shown(this.#anchor) && this.state.selected.has(this.#anchor)) return this.#anchor;
    return [...this.state.selected].sort((a, b) => a - b).find(shown) ?? null;
  }

  /** The grid as the keys see it: its rows of slides, and where sections and chapters start. */
  #ground(): SelectionGround | null {
    const model = this.#parts.document.model;
    const layout = this.#parts.view.layout;
    if (!model || !layout) return null;
    const rows: (number | null)[][] = [];
    const sectionStarts = new Set<number>();
    const chapterStarts = new Set<number>();
    let section: Heading | null | undefined;
    let chapter: Heading | null | undefined;
    for (const row of layout.rows) {
      if (row.kind !== 'tiles') continue;
      rows.push(row.cells.map((cell) => (cell.kind === 'tile' ? cell.tile.frame.index : null)));
      for (const tile of row.tiles) {
        // The section of a slide: its nearest heading that is no subsection.
        let own = tile.frame.heading;
        while (own && own.rank > 2) own = own.parent;
        const above = chapterOf(own);
        if (own !== section) sectionStarts.add(tile.frame.index);
        if (above !== chapter) chapterStarts.add(tile.frame.index);
        section = own;
        chapter = above;
      }
    }
    const scroller = this.#parts.host.renderRoot.querySelector<HTMLElement>('.scroller');
    const pageRows = Math.max(1, Math.floor((scroller?.clientHeight ?? 0) / (layout.tileHeight + this.#parts.zoom.gap)));
    return { rows, sectionStarts, chapterStarts, pageRows };
  }

  /**
   * Moves the selection by a key, as in a file manager: alone the slide moved to is selected,
   * with `extend` (Shift) everything from the anchor to it. The slide comes into view and
   * takes the focus. False when there is no slide that way.
   */
  #move(move: SelectionMove, extend: boolean): boolean {
    const from = this.#cursor;
    const ground = from === null ? null : this.#ground();
    if (from === null || !ground) return false;
    const target = moveTarget(from, move, ground);
    if (target === null) return false;
    const order = ground.rows.flat().filter((index): index is number => index !== null);
    const anchor = this.#anchor !== null && order.includes(this.#anchor) ? this.#anchor : from;
    const next = clickSelection(this.state.selected, anchor, target, { toggle: false, extend }, order);
    this.set(next.selected, next.anchor);
    this.#last = target;
    this.#parts.navigate.reveal(target, { focus: true });
    return true;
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

  #togglePanel(): void {
    this.state.panelOpen = !this.state.panelOpen;
    storeFlag(SELECTION_STORAGE_KEY, this.state.panelOpen);
  }

  async #copy(): Promise<void> {
    const text = this.text;
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      copied = legacyCopy(text, document.body);
    }
    this.#parts.panels.say(copied ? `Copied the ${cardWord(this.#parts.host.model)} numbers: ${text}` : text);
  }

  /** Escape drops the selection; false when there is none or for any other key. */
  escape(event: KeyboardEvent): boolean {
    if (event.key !== 'Escape' || this.state.selected.size === 0) return false;
    this.set(new Set(), null);
    return true;
  }

  panel(): TemplateResult {
    return renderSelectionPanel({
      word: cardWord(this.#parts.host.model), size: this.state.selected.size, text: this.text, relations: this.#relations, relatedOnly: this.#parts.host.relatedOnly,
      hide: () => this.#togglePanel(), clear: () => this.set(new Set(), null), copy: () => void this.#copy(),
      follow: (kind, select) => this.#follow(kind, select), toggleRelated: () => this.#toggleRelated(),
    });
  }
}
