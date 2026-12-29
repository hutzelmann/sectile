/*
 * The keys in the grid. The arrows go from page to page; Tab comes in at one page, goes through
 * what that page offers and leaves past the pages. What folds (headings, names of groups,
 * piles) is reached from a page with Shift+Tab, and from there with the up and down arrows.
 */
import { chapterOf, type Heading } from '../core/model.js';
import type { Layout } from '../core/layout.js';
import { moveTarget, type SelectionGround, type SelectionMove } from '../core/selection.js';
import type { ViewerParts } from './parts.js';
import { selectionMoveOf } from './util.js';

/** What the browser gives the focus to, inside the grid. */
const FOCUSABLE = 'button, a[href], input, select, textarea, [tabindex]';
/** What folds: the button of a heading or of the name of a group, and a pile. */
const FOLDS = '.heading-button, button.stub';
/** What Tab stays within: a page with what it offers, a heading with what it offers, a pile. */
const SCOPE = '.tile, [data-heading], button.stub';

/**
 * Whether the last press was a key and not a pointer, anywhere in the window: the press that opens a PDF is made on
 * the page around the viewer, on a card or a button of a list. True before any press. The browser's own `:focus-visible`
 * does not tell: a focus given by script keeps what the button before it had, also after a tap on that button.
 */
let keyed = true;
globalThis.addEventListener?.('keydown', () => { keyed = true; }, true);
globalThis.addEventListener?.('pointerdown', () => { keyed = false; }, true);

/** What the keys ask of the selection. */
export interface KeysSelection {
  readonly size: number;
  /** The page the keys of a selection stand on, while no page has the focus. */
  cursor(): number | null;
  /** Selects from where the selection began (else `from`) up to `target`, among `order`. */
  extendTo(from: number, target: number, order: number[]): void;
}

export class GridKeys {
  readonly #parts: ViewerParts;
  readonly #selection: KeysSelection;
  /** The page visited last: where Tab comes in, and where the arrows go on from. */
  #at: number | null = null;
  /** What folds and gets the focus once it is drawn: the first of these that is there. */
  #wanted: string[] = [];
  /** What had the focus before the drawing; null while the viewer had none. */
  #held: { key: string | null } | null = null;
  /**
   * A key leads to the page that gets the focus next: it shows the ring of the keys. Firefox shows none by itself
   * for a focus given by script after a click or tap; a pointer's own focus never shows one.
   */
  byKey = false;

  constructor(parts: ViewerParts, selection: KeysSelection) {
    this.#parts = parts;
    this.#selection = selection;
  }

  /** Before a drawing: whether the viewer has the focus, and the key of what has it. */
  hold(): void {
    const active = this.#root.activeElement;
    this.#held = active ? { key: active.getAttribute('data-fk') } : null;
  }

  /**
   * The one rule for a focus that a drawing took away, because what had it is gone (the button of the
   * selection, a panel, a menu) or was moved: it goes to the same thing drawn anew, else to the page the
   * keys stand on, else to the grid. So the keys of the viewer never go dead.
   */
  #keep(sheet: HTMLElement): void {
    const held = this.#held;
    this.#held = null;
    const { activeElement, body } = sheet.ownerDocument;
    // Not where the focus stayed in the viewer, nor where the page gave it to something of its own.
    if (!held || this.#root.activeElement || (activeElement && activeElement !== body)) return;
    const stand = this.#stand();
    const target = (held.key === null ? null : sheet.querySelector<HTMLElement>(`[data-fk="${held.key}"]`))
      ?? (stand === null ? null : sheet.querySelector<HTMLElement>(`.tile[data-frame="${stand}"] .thumb`))
      ?? sheet.closest<HTMLElement>('.scroller');
    target?.focus({ preventScroll: true });
  }

  /** Another PDF: no page visited. */
  reset(): void {
    this.#at = null;
    this.#wanted = [];
  }

  /** A new version of the PDF: the page visited goes along; `move` gives its new index, or -1. */
  adopt(move: (index: number) => number): void {
    this.#at = this.#at !== null && move(this.#at) >= 0 ? move(this.#at) : null;
  }

  /** The page whose row is drawn also out of view, so that Tab finds it. */
  get pinned(): number | null {
    const layout = this.#parts.view.layout;
    return this.#at !== null && layout && layout.rowOfFrame[this.#at] >= 0 ? this.#at : null;
  }

  get #root(): ShadowRoot {
    return this.#parts.host.renderRoot as ShadowRoot;
  }

  /**
   * The page Tab comes in at: the one visited last; where that is not shown, the next one
   * that is; where none was visited, the first one in view.
   */
  home(): number | null {
    const layout = this.#parts.view.layout;
    if (!layout) return null;
    const shown = (frame: number): boolean => layout.rowOfFrame[frame] >= 0;
    const at = this.#at;
    if (at !== null) {
      if (shown(at)) return at;
      const order = this.#parts.search.order(true).filter(shown);
      const near = order.find((frame) => frame > at) ?? order[order.length - 1];
      if (near !== undefined) return near;
    }
    const top = this.#parts.scroll.top - this.#parts.view.padding;
    let first: number | null = null;
    for (const row of layout.rows) {
      if (row.kind !== 'tiles' || row.tiles.length === 0) continue;
      first ??= row.tiles[0].frame.index;
      // In view: at least its upper half.
      if (row.top + row.height / 2 >= top) return row.tiles[0].frame.index;
    }
    return first;
  }

  /** The focus came to something in the grid: a page becomes the one visited. */
  focused(event: FocusEvent): void {
    const tile = (event.target as Element).closest?.<HTMLElement>('.tile');
    if (tile) this.#at = Number(tile.dataset.frame);
    // The grid itself, as after a PDF is opened: the page the keys come in at shows its ring where a key opened it.
    else (event.target as Element).toggleAttribute?.('data-keys', keyed);
    this.byKey = false;
    this.apply();
  }

  /**
   * After every drawing and every move of the focus: of all that could take the focus in the
   * grid, only what belongs to one page (or to the heading that has the focus) is a stop for
   * Tab. Extensions draw buttons of their own on pages and headings: they follow the same rule.
   */
  apply(): void {
    const sheet = this.#root.querySelector<HTMLElement>('.sheet');
    if (!sheet) return;
    this.#takeWanted(sheet);
    this.#keep(sheet);
    const active = this.#root.activeElement;
    const home = this.home();
    const scope = active && sheet.contains(active)
      ? active.closest(SCOPE)
      : home === null ? null : sheet.querySelector(`.tile[data-frame="${home}"]`);
    for (const element of sheet.querySelectorAll<HTMLElement>(FOCUSABLE)) {
      const stop = scope !== null && scope.contains(element) ? 0 : -1;
      if (element.tabIndex !== stop) element.tabIndex = stop;
    }
  }

  #takeWanted(sheet: HTMLElement): void {
    if (this.#wanted.length === 0) return;
    const found = this.#wanted.map((key) => sheet.querySelector<HTMLElement>(`[data-fk="${key}"]`)).find((element) => element !== null);
    this.#wanted = [];
    // Wanted by a key: see `byKey`.
    found?.focus({ preventScroll: true, focusVisible: true });
  }

  /** A key pressed while the focus is in the grid; true when it was one of the grid's. */
  key(event: KeyboardEvent, scroller: Element): boolean {
    const active = this.#root.activeElement as HTMLElement | null;
    if (!active || event.metaKey || event.altKey) return false;
    if (event.key === 'Tab') return this.#tab(active, event.shiftKey);
    if (active.matches(FOLDS)) return this.#foldKey(event, active);
    const tile = active.closest<HTMLElement>('.tile');
    // On the grid itself an arrow comes in at a page, which Enter enlarges; with a selection the keys go on from it.
    const onGrid = active === scroller;
    if (onGrid && this.#selection.size === 0 && event.key !== 'Enter') return this.#comeIn(event);
    const from = tile ? Number(tile.dataset.frame) : onGrid ? this.#stand() : null;
    if (from === null) return false;
    const move = selectionMoveOf(event);
    // Also at the end of the grid the key is the grid's: it does not scroll away.
    if (move) this.#move(from, move, event.shiftKey);
    return move !== null || (onGrid && this.#open(event, from));
  }

  /** The page the keys stand on while the grid itself has the focus: that of the selection, else the one Tab would come in at. */
  #stand(): number | null {
    return this.#selection.size === 0 ? this.home() : this.#selection.cursor();
  }

  /** A plain arrow while the grid itself has the focus and nothing is selected: to the page Tab would come in at. */
  #comeIn(event: KeyboardEvent): boolean {
    return event.key.startsWith('Arrow') && !event.ctrlKey && !event.shiftKey && this.enter();
  }

  /** Enter while the grid itself has the focus: enlarges the page the keys stand on. */
  #open(event: KeyboardEvent, from: number): boolean {
    const frame = this.#parts.document.model?.frames[from];
    if (event.key !== 'Enter' || event.ctrlKey || event.shiftKey || !frame) return false;
    this.#parts.opening.activate({ frame, step: frame.pages.length - 1, whole: true });
    return true;
  }

  /** Down from the search field: into the grid, at the page Tab would come in at. */
  enter(): boolean {
    const home = this.home();
    if (home === null) return false;
    this.byKey = true;
    this.#parts.navigate.reveal(home, { focus: true });
    return true;
  }

  /**
   * Tab at the edge of what a page or a heading offers. Back from a page: to the heading it
   * stands under. On from a heading: back to the page. Everything else is the browser's.
   */
  #tab(active: HTMLElement, back: boolean): boolean {
    const scope = active.closest<HTMLElement>(SCOPE);
    if (!scope) return false;
    const stops = [...scope.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((element) => !(element as HTMLButtonElement).disabled);
    if (scope.matches('button')) stops.unshift(scope);
    if (active !== (back ? stops[0] : stops[stops.length - 1])) return false;
    const page = scope.matches('.tile');
    if (page && back) {
      const heading = this.#headingOf(Number(scope.dataset.frame));
      return heading !== null && this.#toFold([`h${heading.id}`]);
    }
    if (!page && !back) return this.enter();
    return false;
  }

  /** The heading a page stands under, as far as it shows in the grid. */
  #headingOf(frame: number): Heading | null {
    const layout = this.#parts.view.layout;
    let heading = this.#parts.document.model?.frames[frame]?.heading ?? null;
    while (heading && layout && layout.rowOfHeading[heading.id] < 0) heading = heading.parent;
    return layout ? heading : null;
  }

  /** On what folds, the up and down arrows go to what folds before and after it; Home and End to the first and last. */
  #foldKey(event: KeyboardEvent, active: HTMLElement): boolean {
    const layout = this.#parts.view.layout;
    const step = { ArrowUp: -1, ArrowDown: 1, Home: -Infinity, End: Infinity }[event.key];
    if (step === undefined || event.ctrlKey || event.shiftKey || !layout) return false;
    const ring = foldKeys(layout);
    const at = ring.indexOf(active.dataset.fk ?? '');
    if (at < 0) return false;
    // A name that is not drawn as a button is passed: the next ones are tried after it.
    const wanted = step < 0 ? ring.slice(0, at).reverse() : ring.slice(at + 1);
    if (!Number.isFinite(step)) wanted.reverse();
    if (wanted.length > 0) this.#toFold(wanted.slice(0, 4));
    return true;
  }

  /** Brings what folds into view and gives it the focus once it is drawn; `keys` in the order to try. */
  #toFold(keys: string[]): boolean {
    const layout = this.#parts.view.layout;
    const index = layout ? rowOfFold(layout, keys[0]) : -1;
    if (!layout || index < 0) return false;
    const row = layout.rows[index];
    const top = row.top + this.#parts.view.padding;
    const { viewHeight } = this.#parts.view.state;
    const seen = top >= this.#parts.scroll.top && top + row.height <= this.#parts.scroll.top + viewHeight;
    if (!seen) this.#parts.scroll.set(Math.max(0, top - Math.max(8, (viewHeight - row.height) * 0.3)));
    this.#wanted = keys;
    this.#parts.host.requestUpdate();
    return true;
  }

  /** The grid as the keys see it: its rows of pages, and where sections and chapters start. */
  #ground(): SelectionGround | null {
    const layout = this.#parts.view.layout;
    if (!this.#parts.document.model || !layout) return null;
    const rows: (number | null)[][] = [];
    const sectionStarts = new Set<number>();
    const chapterStarts = new Set<number>();
    let section: Heading | null | undefined;
    let chapter: Heading | null | undefined;
    for (const row of layout.rows) {
      if (row.kind !== 'tiles') continue;
      rows.push(row.cells.map((cell) => (cell.kind === 'tile' ? cell.tile.frame.index : null)));
      for (const tile of row.tiles) {
        // The section of a page: its nearest heading that is no subsection.
        let own = tile.frame.heading;
        while (own && own.rank > 2) own = own.parent;
        const above = chapterOf(own);
        if (own !== section) sectionStarts.add(tile.frame.index);
        if (above !== chapter) chapterStarts.add(tile.frame.index);
        section = own;
        chapter = above;
      }
    }
    const scroller = this.#root.querySelector<HTMLElement>('.scroller');
    const pageRows = Math.max(1, Math.floor((scroller?.clientHeight ?? 0) / (layout.tileHeight + this.#parts.zoom.gap)));
    return { rows, sectionStarts, chapterStarts, pageRows };
  }

  /**
   * Goes to the page a key leads to: it comes into view and takes the focus. The selection
   * stays as it is; with `extend` (Shift) it takes in everything up to that page.
   */
  #move(from: number, move: SelectionMove, extend: boolean): void {
    const ground = this.#ground();
    const target = ground ? moveTarget(from, move, ground) : null;
    if (!ground || target === null) return;
    if (extend) this.#selection.extendTo(from, target, ground.rows.flat().filter((index): index is number => index !== null));
    this.#at = target;
    this.byKey = true;
    this.#parts.navigate.reveal(target, { focus: true });
  }
}

/** What folds, by the key of its button, from the top of the grid to its end. */
function foldKeys(layout: Layout): string[] {
  const keys = new Set<string>();
  for (const row of layout.rows) {
    if (row.kind === 'heading') keys.add(`h${row.heading.id}`);
    if (row.kind !== 'tiles') continue;
    row.cells.forEach((cell, column) => {
      // The name of a group or the tab of a folder, in the lane above the column it starts in.
      for (const part of row.parts) if (part.from === column && part.first && row.lane > 0) keys.add(`h${part.heading.id}`);
      if (cell.kind === 'stub') keys.add(`p${cell.heading.id}`);
    });
  }
  return [...keys];
}

/** The row in which what folds stands; -1 where it does not show. */
function rowOfFold(layout: Layout, key: string): number {
  const id = Number(key.slice(1));
  if (key.startsWith('h')) return layout.rowOfHeading[id] ?? -1;
  return layout.rows.findIndex((row) => row.kind === 'tiles' && row.cells.some((cell) => cell.kind === 'stub' && cell.heading.id === id));
}
