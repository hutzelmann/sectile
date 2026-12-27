/*
 * What is folded: sections and groups, the piles of a heading's own slides, the folders of
 * sections and the slides shown step by step; and the fold button of the toolbar.
 */
import { fitsFolder, hasOwnPile, isGroup, type TilesRow, type TrayPart } from '../core/layout.js';
import type { DocumentModel, Frame, Heading } from '../core/model.js';
import { drawn, type ViewerParts } from './parts.js';
import type { Pending } from './place.js';
import { countFrames } from './util.js';

export class Folds {
  readonly #parts: ViewerParts;
  readonly state: {
    /** Headings that are folded. */
    collapsed: ReadonlySet<number>;
    /** Headings whose own slides lie in one pile without a name. Apart from `collapsed`: folding a heading hides its pile, opening it shows the pile again. */
    piled: ReadonlySet<number>;
    /** Slides shown step by step. */
    unfolded: ReadonlySet<number>;
  };
  /** Number of slides under each heading, by heading id. */
  #counts = new Map<number, number>();
  /** Ids of the headings that are groups, in document order. */
  #groups: number[] = [];
  /**
   * Ids of the headings the first fold step puts into `piled`, in document order: those whose
   * own slides can lie in a pile without a name, and those that can lie in a folder, also
   * without slides of their own.
   */
  #piles: number[] = [];
  /**
   * What stood at the top of the grid when everything was folded, and the folded set that
   * made: opening everything goes back there while nothing was folded by hand or moved since.
   */
  #beforeFold: { anchor: Pending | null; collapsed: ReadonlySet<number> } | null = null;
  /**
   * What stood at the top of the grid when the slides were folded into piles, where the fold
   * put the pile that took its place, and the sets it made. Folding everything right after goes
   * on from the slide, not from what the row of folders at the top begins with, while nothing
   * was folded by hand or moved since.
   */
  #beforePiles: {
    anchor: Pending | null; kept: Pending | null; collapsed: ReadonlySet<number>; piled: ReadonlySet<number>;
    /** Where the grid stood once the fold was applied. */
    scrollTop: number | null;
  } | null = null;

  constructor(parts: ViewerParts) {
    this.#parts = parts;
    this.state = drawn(parts, { collapsed: new Set<number>(), piled: new Set<number>(), unfolded: new Set<number>() });
  }

  /** Opens everything, for another PDF. */
  reset(): void {
    this.state.collapsed = new Set();
    this.state.piled = new Set();
    this.state.unfolded = new Set();
  }

  /** Takes what can be folded from a new reading of the PDF. */
  adopt(model: DocumentModel): void {
    this.#counts = countFrames(model);
    this.#groups = model.headings.filter(isGroup).map((heading) => heading.id);
    this.#piles = model.headings.filter((heading) => hasOwnPile(heading) || fitsFolder(heading)).map((heading) => heading.id);
  }

  /**
   * What is folded, as it stands in a new version of the PDF (-1 and missing: gone). The
   * returned call takes it over, once that version is the one shown.
   */
  carry(heading: (id: number) => number, frames: (ids: ReadonlySet<number>) => Set<number>): () => void {
    const moved = (ids: ReadonlySet<number>) => new Set([...ids].map(heading).filter((id) => id >= 0));
    const collapsed = moved(this.state.collapsed);
    const piled = moved(this.state.piled);
    return () => {
      this.state.collapsed = collapsed;
      this.state.piled = piled;
      this.state.unfolded = frames(this.state.unfolded);
    };
  }

  /** Number of slides under each heading. */
  get counts(): ReadonlyMap<number, number> {
    return this.#counts;
  }

  /** How many slides under a heading the search found; null without a search. */
  found(id: number): number | null {
    const matches = this.#parts.search.matches;
    if (!matches) return null;
    if (this.#foundFor !== matches) {
      this.#foundFor = matches;
      this.#found = new Map();
      const frames = this.#parts.document.model?.frames ?? [];
      for (const index of matches) for (let h = frames[index]?.heading ?? null; h; h = h.parent) this.#found.set(h.id, (this.#found.get(h.id) ?? 0) + 1);
    }
    return this.#found.get(id) ?? 0;
  }

  #found = new Map<number, number>();
  #foundFor: ReadonlySet<number> | null = null;

  /** The number beside a heading: its slides, and under a search how many of them were found ("3 of 16"). */
  said(id: number): string {
    const count = this.#counts.get(id) ?? 0;
    const found = this.found(id);
    return found === null || count === 0 ? String(count) : `${found} of ${count}`;
  }

  /** Opens every section and pile, so that none hides a match of a search. */
  openAll(): void {
    if (this.state.collapsed.size > 0) this.state.collapsed = new Set();
    if (this.state.piled.size > 0) this.state.piled = new Set();
  }

  /** Opens the sections around a heading or a slide. */
  openAround(heading: Heading | null): void {
    const next = new Set(this.state.collapsed);
    for (let h = heading; h; h = h.parent) next.delete(h.id);
    if (next.size !== this.state.collapsed.size) this.state.collapsed = next;
  }

  /** Opens the pile of a heading's own slides, where they lie in one. */
  unpile(heading: Heading): void {
    if (!this.state.piled.has(heading.id)) return;
    const piled = new Set(this.state.piled);
    piled.delete(heading.id);
    this.state.piled = piled;
  }

  /** A target of the grid was applied: after a fold into piles, remembers where the grid stood. */
  applied(pending: Pending): void {
    const piles = this.#beforePiles;
    if (piles && piles.kept === pending) piles.scrollTop = this.#parts.scroll.top;
  }

  /** What the toolbar's fold button does with the step it showed. */
  fold(step: 'piles' | 'all' | 'open'): void {
    if (step === 'open') this.#expandAll();
    else if (step === 'piles') this.#foldPiles();
    else this.#collapseAll();
  }

  toggle(heading: Heading): void {
    this.#parts.scroll.sync();
    // While slides are folded into piles, an opened section that can lie in a folder goes back
    // into it rather than onto a folded heading row among the folders.
    if (!this.state.collapsed.has(heading.id) && this.state.piled.size > 0 && fitsFolder(heading) && this.#foldBack(heading)) return;
    const next = new Set(this.state.collapsed);
    if (next.has(heading.id)) next.delete(heading.id);
    else next.add(heading.id);
    const layout = this.#parts.view.layout;
    const row = layout && layout.rowOfHeading[heading.id] >= 0 ? layout.rows[layout.rowOfHeading[heading.id]] : null;
    if (row) {
      // Keep the heading where it is while its content appears or disappears.
      this.#parts.scroll.show({
        kind: 'heading', id: heading.id, align: 'anchor', fraction: 0,
        offset: Math.max(0, row.top + this.#parts.view.padding - this.#parts.scroll.top),
      });
    }
    this.state.collapsed = next;
  }

  /**
   * What the toolbar's fold button does next. It folds more with each use and then opens
   * everything: the slides into piles (groups and the own slides of sections), then all
   * sections, then all open. Taken from what is folded, not counted, so folding by hand never
   * puts it out of step.
   */
  get step(): 'piles' | 'all' | 'open' {
    const model = this.#parts.document.model;
    if (!model || model.chapters.length === 0) return 'all';
    // The control stops at the chapters: it never folds a part.
    if (model.chapters.every((heading) => this.state.collapsed.has(heading.id))) return 'open';
    const unfolded = this.#groups.some((id) => !this.state.collapsed.has(id)) || this.#piles.some((id) => !this.state.piled.has(id));
    return unfolded ? 'piles' : 'all';
  }

  /**
   * Folds every group into its stub and the own slides of every section into a pile without
   * a name; a section whose slides all lie in piles then lies in a folder. The row at the top
   * stays where it is: a slide that goes into a pile leaves the pile at its height.
   */
  #foldPiles(): void {
    const model = this.#parts.document.model;
    if (!model) return;
    const anchor = this.#parts.scroll.anchorAt(0);
    const kept = this.#inPile(model, anchor);
    this.#parts.scroll.show(kept);
    this.state.collapsed = new Set([...this.state.collapsed, ...this.#groups]);
    this.state.piled = new Set([...this.state.piled, ...this.#piles]);
    this.#beforePiles = { anchor, kept, collapsed: this.state.collapsed, piled: this.state.piled, scrollTop: null };
  }

  /** What to keep in view through the fold into piles, for what stood at the top before it. */
  #inPile(model: DocumentModel, anchor: Pending | null): Pending | null {
    const owner = anchor?.kind === 'frame' ? model.frames[anchor.id].heading : null;
    // A slide that goes into a pile leaves the pile in its place.
    if (anchor && owner && isGroup(owner)) {
      return { kind: 'heading', id: owner.id, align: 'anchor', fraction: anchor.fraction, offset: anchor.offset };
    }
    if (anchor?.kind === 'frame' && owner && hasOwnPile(owner)) return this.#onPile(anchor, owner);
    return anchor;
  }

  /** The pile is kept by its top: put it where the top of the slide's tile is now. */
  #onPile(anchor: Pending, owner: Heading): Pending {
    const layout = this.#parts.view.layout;
    if (!layout) return anchor;
    const row = layout.rows[layout.rowOfFrame[anchor.id]];
    const lane = row?.kind === 'tiles' ? row.lane : 0;
    const offset = (anchor.offset ?? 0) + lane - (anchor.fraction ?? 0) * (row?.height ?? 0);
    return { kind: 'pile', id: owner.id, align: 'anchor', fraction: 0, offset };
  }

  /**
   * The folder a section lies in: the row and the part where it starts. Null when the section
   * has a row of its own or is not shown.
   */
  #folderStart(section: Heading): { row: TilesRow; part: TrayPart } | null {
    const layout = this.#parts.view.layout;
    const index = layout ? layout.rowOfHeading[section.id] : -1;
    const row = layout && index >= 0 ? layout.rows[index] : null;
    if (!row || row.kind !== 'tiles') return null;
    const part = row.parts.find((p) => p.kind === 'folder' && p.heading === section && p.first);
    return part ? { row, part } : null;
  }

  /**
   * Keeps in place what stood before a section in the row where its folder starts, while the
   * section gets its heading row back: the first thing in that row, by the top of its tiles,
   * or the section's heading at the row's top when its folder started the row.
   */
  #keepBeforeFolder(start: { row: TilesRow; part: TrayPart }): Pending {
    const { row, part } = start;
    const offset = row.top + this.#parts.view.padding - this.#parts.scroll.top;
    if (part.from === 0) return { kind: 'heading', id: part.heading.id, align: 'anchor', fraction: 0, offset };
    return this.#keepFirstCell(row);
  }

  /** Keeps a row of tiles in place by its first cell, below its lane, which may come or go. */
  #keepFirstCell(row: TilesRow): Pending {
    const cell = row.cells[0];
    const below = row.top + this.#parts.view.padding - this.#parts.scroll.top + row.lane;
    if (cell.kind === 'tile') return { kind: 'frame', id: cell.tile.frame.index, align: 'anchor', fraction: 0, offset: below, lane: true };
    if (cell.kind === 'stub' && cell.own) return { kind: 'pile', id: cell.heading.id, align: 'anchor', fraction: 0, offset: below };
    return { kind: 'heading', id: cell.heading.id, align: 'anchor', fraction: 0, offset: below, lane: true };
  }

  /**
   * Puts a section that has its heading row back into its folder: its own slides into their
   * pile, its groups into theirs. What stood before it keeps its place, so the folder rejoins
   * that row where it fits. False when the section shows no heading row.
   */
  #foldBack(section: Heading): boolean {
    const layout = this.#parts.view.layout;
    const index = layout ? layout.rowOfHeading[section.id] : -1;
    if (!layout || index < 0 || layout.rows[index].kind !== 'heading') return false;
    let before = index - 1;
    while (before >= 0 && layout.rows[before].kind === 'break') before--;
    const row = before >= 0 ? layout.rows[before] : null;
    if (row?.kind === 'tiles') this.#parts.scroll.show(this.#keepFirstCell(row));
    else if (row?.kind === 'heading') {
      this.#parts.scroll.show({ kind: 'heading', id: row.heading.id, align: 'anchor', fraction: 0, offset: row.top + this.#parts.view.padding - this.#parts.scroll.top });
    } else {
      this.#parts.scroll.show(this.#parts.scroll.anchorAt(0));
    }
    this.state.piled = new Set([...this.state.piled, section.id]);
    this.state.collapsed = new Set([...this.state.collapsed, ...section.children.map((child) => child.id)]);
    return true;
  }

  /**
   * Opens a section that lies in a folder, wholly (by the name on its tab) or one of its piles,
   * and gives focus to the first slide that comes out. The section gets its heading row back.
   */
  openFolder(section: Heading, what: Heading | 'all'): void {
    this.#parts.scroll.sync();
    const start = this.#folderStart(section);
    if (start) this.#parts.scroll.show(this.#keepBeforeFolder(start));
    const piled = new Set(this.state.piled);
    const collapsed = new Set(this.state.collapsed);
    if (what === 'all' || what === section) piled.delete(section.id);
    if (what === 'all') for (const child of section.children) collapsed.delete(child.id);
    else if (what !== section) collapsed.delete(what.id);
    const opened = what === 'all' ? section : what;
    const first = opened.frames[0] ?? this.#parts.document.model?.frames[opened.frameIndex];
    if (first) this.#parts.scroll.focusNext(first.index);
    this.state.piled = piled;
    this.state.collapsed = collapsed;
  }

  /** Opens the pile of a heading's own slides in its place, and gives focus to the first of them. */
  openPile(heading: Heading): void {
    if (this.#folderStart(heading)) {
      this.openFolder(heading, heading);
      return;
    }
    this.#parts.scroll.sync();
    const layout = this.#parts.view.layout;
    const index = layout ? layout.rowOfHeading[heading.id] : -1;
    const first = heading.frames[0];
    if (layout && index >= 0) {
      // Keep the heading where it is while the slides take the place of the pile below it.
      this.#parts.scroll.show({
        kind: 'heading', id: heading.id, align: 'anchor', fraction: 0,
        offset: layout.rows[index].top + this.#parts.view.padding - this.#parts.scroll.top,
      });
    }
    if (first) this.#parts.scroll.focusNext(first.index);
    const next = new Set(this.state.piled);
    next.delete(heading.id);
    this.state.piled = next;
  }

  #collapseAll(): void {
    if (!this.#parts.document.model) return;
    // Right after the slides were folded into piles, the slide that stood at the top then: the
    // row of folders there now begins with whatever stands first in it.
    const piles = this.#beforePiles;
    this.#beforePiles = null;
    this.#parts.scroll.sync();
    const untouched = piles !== null && piles.collapsed === this.state.collapsed && piles.piled === this.state.piled
      && piles.scrollTop !== null && Math.abs(piles.scrollTop - this.#parts.scroll.top) < 1;
    const anchor = untouched ? piles.anchor : this.#parts.scroll.anchorAt(0);
    // Every heading but the parts: their dividers stay, above the folded rows of their
    // chapters. A part folded by hand stays folded.
    const collapsed = new Set(this.#parts.document.model.headings
      .filter((heading) => heading.rank > 0 || this.state.collapsed.has(heading.id)).map((heading) => heading.id));
    this.#beforeFold = { anchor, collapsed };
    this.state.collapsed = collapsed;
    this.#parts.scroll.toTop();
  }

  #expandAll(): void {
    this.#parts.scroll.sync();
    const before = this.#beforeFold;
    this.#beforeFold = null;
    // Back to where the reader was before everything was folded, unless they moved or folded
    // by hand since: any of that made another set, or left the top.
    const untouched = before !== null && before.collapsed === this.state.collapsed && this.#parts.scroll.top < 1;
    this.#parts.scroll.show(untouched && before.anchor ? before.anchor : this.#parts.scroll.anchorAt(0));
    this.state.collapsed = new Set();
    this.state.piled = new Set();
  }

  toggleUnfold(frame: Frame): void {
    const next = new Set(this.state.unfolded);
    if (next.has(frame.index)) next.delete(frame.index);
    else next.add(frame.index);
    this.state.unfolded = next;
  }
}
