/*
 * Where the grid is scrolled to: what to keep in place or bring into view with the next layout,
 * a place that holds while the grid settles, and the slide that gets focus.
 */
import type { ReactiveController } from 'lit';
import { rowAt, type Layout, type Row } from '../core/layout.js';
import type { DocumentModel } from '../core/model.js';
import type { Place } from './details.js';
import { drawn, type ViewerParts } from './parts.js';
import { HOLD_MS, pendingFor, type Pending } from './place.js';
import { contentRow } from './util.js';

export class Scrolling implements ReactiveController {
  readonly #parts: ViewerParts;
  readonly state: { top: number };
  #pending: Pending | null = null;
  /** True when the position was set by the viewer and must be written to the grid. */
  #owned = false;
  #frame = 0;
  /** Frame to keep in view until the structure is complete or the reader scrolls. */
  #follow: number | null = null;
  /** A place set before the slides were known. */
  #wishPlace: Place | null = null;
  /**
   * A place that was set and holds for a moment: the grid keeps that slide at the top while
   * it settles (headings push in, a scroll bar appears), until the reader scrolls.
   */
  #hold: { place: Place; until: number } | null = null;
  /** Slide that gets focus with the next update. */
  #focusFrame: number | null = null;
  /** The heading gone to and where the grid stood then. */
  #aimed: { id: number; top: number } | null = null;

  constructor(parts: ViewerParts) {
    this.#parts = parts;
    this.state = drawn(parts, { top: 0 });
    parts.host.addController(this);
  }

  hostDisconnected(): void {
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
  }

  get top(): number {
    return this.state.top;
  }

  /**
   * The heading that was gone to, as long as the grid stands where that put it. At the end of
   * the grid a heading cannot come to the top: it is still the place the reader chose.
   */
  get aimed(): number | null {
    if (this.#aimed && Math.abs(this.#aimed.top - this.state.top) > 1) this.#aimed = null;
    return this.#aimed?.id ?? null;
  }

  /** Takes what to bring into view with the next layout. */
  show(pending: Pending | null): void {
    this.#pending = pending;
  }

  /** What is at the top stays there through the next change of the layout. */
  keepPlace(): void {
    this.#pending = this.anchorAt(0);
  }

  /** As `keepPlace`, unless a target is waiting already. */
  holdTop(): void {
    this.#pending ??= this.anchorAt(0);
  }

  /** Keeps a held place, else what is at the top, unless a target is waiting already. */
  holdPlace(): void {
    this.#pending ??= this.#keepAnchor();
  }

  toTop(): void {
    this.set(0);
  }

  /** A place set or a slide followed holds no longer. */
  readerMoved(): void {
    this.#follow = null;
    this.#hold = null;
  }

  /** A slide followed is let go of; a place that was set still holds. */
  unfollow(): void {
    this.#follow = null;
  }

  /** Keeps this slide in view while headings push in around it. */
  follow(frame: number): void {
    this.#follow = frame;
  }

  focusNext(frame: number): void {
    this.#focusFrame = frame;
  }

  /** The slide to give focus to now, once; null for none. */
  takeFocus(): number | null {
    const frame = this.#focusFrame;
    this.#focusFrame = null;
    return frame;
  }

  /** Before an update: a scroll the reader made since the last scroll event must not be undone. */
  catchUp(): void {
    if (!this.#owned && !this.#pending) this.sync();
  }

  /** After an update: writes a position the viewer set into the grid. */
  write(scroller: HTMLElement | null): void {
    if (!scroller || !this.#owned) return;
    this.#owned = false;
    if (Math.abs(scroller.scrollTop - this.state.top) > 0.5) scroller.scrollTop = this.state.top;
  }

  /**
   * A bar above the grid that grows or shrinks (the changes bar taking a second line)
   * pushes the grid down or up. Scroll by as much, so the slides stay where they are on
   * the screen. At the very top there is nothing to hold.
   */
  pushedBy(shift: number): void {
    if (Math.abs(shift) < 1 || this.state.top <= 0 || this.#pending) return;
    // A place that holds says which slide stands at the top of the grid, wherever the grid is
    // on the screen: the toolbar of a viewer just made takes its last line while the place is
    // applied, and scrolling on by that line would leave the place that was asked for.
    if (this.#held()) return;
    this.set(Math.max(0, this.state.top + shift));
  }

  /** Shows the start of the grid, for another PDF. */
  reset(): void {
    this.set(0);
    this.#pending = null;
    this.#follow = null;
  }

  /** A PDF is being read: a place set before its slides were known holds from now on. */
  startHold(): void {
    if (this.#wishPlace) this.#hold = { place: this.#wishPlace, until: Infinity };
    this.#wishPlace = null;
  }

  /** The PDF is read through: what held does so for a moment more, and no slide is followed. */
  endHold(): void {
    if (this.#hold) this.#hold.until = performance.now() + HOLD_MS;
    this.#follow = null;
  }

  /** A new reading of the outline is about to be shown: what to keep in view through it. */
  keepThrough(model: DocumentModel): void {
    const held = this.#held(model);
    if (this.#follow !== null) {
      // A slide asked for by link stays in view while headings push in around it.
      this.#pending = { kind: 'frame', id: this.#follow, align: 'reveal' };
    } else if (held) {
      this.#pending = held;
    } else if (this.#parts.document.model) {
      this.holdTop();
    }
  }

  /**
   * The place in the grid: the slide at the top (by page label), how far it is scrolled past
   * (`fraction` of its row) and how far below the top its row begins otherwise (`offset`, in
   * pixels). Null before the grid is laid out. Setting it scrolls there; before the PDF is
   * read, as soon as its slides are known.
   */
  get place(): Place | null {
    const model = this.#parts.document.model;
    const layout = this.#parts.view.layout;
    const anchor = this.anchorAt(0);
    if (!model || !layout || !anchor) return null;
    if (anchor.kind === 'frame') return { slide: model.frames[anchor.id].name, fraction: anchor.fraction ?? 0, offset: anchor.offset ?? 0 };
    // A heading at the top: the first slide below it, where it stands now.
    for (let i = Math.max(0, rowAt(layout.rows, this.state.top - this.#parts.view.padding)); i < layout.rows.length; i++) {
      const row = layout.rows[i];
      if (row.kind === 'tiles' && row.tiles.length > 0) {
        return { slide: row.tiles[0].frame.name, fraction: 0, offset: row.top + this.#parts.view.padding - this.state.top };
      }
    }
    return null;
  }

  set place(value: Place | null) {
    if (!value || typeof value.slide !== 'string') return;
    if (!this.#parts.document.model) {
      this.#wishPlace = value;
      return;
    }
    const pending = pendingFor(this.#parts.document.model, value);
    if (!pending) return;
    this.#hold = { place: value, until: performance.now() + HOLD_MS };
    this.#pending = pending;
    this.#parts.host.requestUpdate();
  }

  /** Where the held place is in this model, or null when nothing holds (any more). */
  #held(model: DocumentModel | null = this.#parts.document.model): Pending | null {
    if (!this.#hold || !model || performance.now() > this.#hold.until) {
      this.#hold = null;
      return null;
    }
    return pendingFor(model, this.#hold.place);
  }

  /** What to keep in view through a change of the layout: a held place, else what is at the top. */
  #keepAnchor(): Pending | null {
    return this.#held() ?? this.anchorAt(0);
  }

  set(top: number): void {
    this.state.top = top;
    this.#owned = true;
  }

  /** The slide at the top of what is in view. */
  topFrame(): number | null {
    const anchor = this.#parts.document.model ? this.anchorAt(0) : null;
    if (!anchor) return null;
    return anchor.kind === 'frame' ? anchor.id : this.#parts.document.model!.headings[anchor.id].frameIndex;
  }

  /**
   * Takes over the scroll position of the grid. Scroll events arrive a frame late, so an
   * action right after a scroll (a key press after focus moved) must not use the old value.
   */
  sync(): void {
    // At rest the grid may have no box and then says 0: the place it had holds.
    if (this.#parts.view.rest.on) return;
    const scroller = this.#parts.view.scroller;
    if (scroller && Math.abs(scroller.scrollTop - this.state.top) > 0.5) this.state.top = scroller.scrollTop;
  }

  /** What is shown at this distance below the top of the grid, to keep it in place later. */
  anchorAt(offset: number, clientX?: number): Pending | null {
    this.sync();
    const layout = this.#parts.view.layout;
    if (!layout || layout.rows.length === 0) return null;
    const y = this.state.top + offset - this.#parts.view.padding;
    const row = contentRow(layout.rows, rowAt(layout.rows, y));
    if (!row) return null;
    // A point in the space around a row (the padding at the top, the gap below a row) is
    // remembered as that row's edge plus the distance to it.
    const inside = Math.min(row.top + row.height, Math.max(row.top, y));
    const fraction = (inside - row.top) / Math.max(1, row.height);
    offset -= y - inside;
    if (row.kind === 'heading') return { kind: 'heading', id: row.heading.id, align: 'anchor', fraction, offset };
    // A placeholder stands for its section: keep that section's heading in place.
    if (row.kind === 'ghost') {
      return { kind: 'heading', id: row.heading.id, align: 'anchor', fraction: 1, offset: offset - fraction * row.height };
    }
    let column = 0;
    if (clientX !== undefined) {
      const scroller = this.#parts.view.scroller!;
      const x = clientX - scroller.getBoundingClientRect().left - this.#parts.view.padding - this.#parts.view.rowInset(layout);
      column = Math.floor(x / (this.#parts.zoom.width + this.#parts.zoom.gap));
    }
    const cell = row.cells[Math.min(row.cells.length - 1, Math.max(0, column))];
    // A pile without a name stands for the slides it holds, not for the heading above it. It
    // is kept by the top of the pile, below any lane, where those slides stood (see #pendingRow).
    if (cell.kind === 'stub' && cell.own) {
      const from = row.top + row.lane;
      const height = Math.max(1, row.height - row.lane);
      const at = Math.min(from + height, Math.max(from, y));
      // `offset` was taken to the edge of the row; take it to the edge of the pile instead.
      return { kind: 'pile', id: cell.heading.id, align: 'anchor', fraction: (at - from) / height, offset: offset + at - inside };
    }
    // The stub of a folded group and the placeholder of an empty one stand for their heading.
    if (cell.kind !== 'tile') return { kind: 'heading', id: cell.heading.id, align: 'anchor', fraction, offset };
    return { kind: 'frame', id: cell.tile.frame.index, align: 'anchor', fraction, offset };
  }

  /** The row a pending scroll target stands in; -1 when it is not shown. */
  #pendingRow(pending: Pending, layout: Layout): number {
    if (pending.kind === 'frame') return layout.rowOfFrame[pending.id];
    if (pending.kind === 'heading') return layout.rowOfHeading[pending.id];
    if (layout.rowOfPile[pending.id] >= 0) return layout.rowOfPile[pending.id];
    // The pile was opened: its first slide stands where it stood.
    const first = this.#parts.document.model?.headings[pending.id]?.frames[0];
    return first ? layout.rowOfFrame[first.index] : -1;
  }

  /** Scrolls so that the row of a target stands where the target asks for it. */
  #bring(pending: Pending, row: Row): void {
    const { viewHeight } = this.#parts.view.state;
    const top = row.top + this.#parts.view.padding;
    if ((pending.kind === 'pile' || (pending.align === 'anchor' && pending.lane)) && row.kind === 'tiles') {
      // A pile is kept by its top below any lane, as are the slides it stands for, so that
      // a lane for the tab of its folder moves neither it nor them.
      const height = Math.max(1, row.height - row.lane);
      this.set(top + row.lane + (pending.fraction ?? 0) * height - (pending.offset ?? 0));
    } else if (pending.align === 'anchor') {
      this.set(top + (pending.fraction ?? 0) * row.height - (pending.offset ?? 0));
    } else if (pending.align === 'top') {
      this.set(top - 4);
    } else if (pending.align === 'centre') {
      this.set(top - (viewHeight - row.height) / 2);
    } else {
      const visible = top >= this.state.top && top + row.height <= this.state.top + viewHeight;
      if (!visible) this.set(top - Math.max(8, (viewHeight - row.height) * 0.3));
    }
  }

  /** Turns a pending scroll target into a scroll position, now that the layout is known. */
  apply(): void {
    const layout = this.#parts.view.layout;
    if (!layout) return;
    const pending = this.#pending;
    const max = Math.max(0, this.#parts.view.contentHeight - this.#parts.view.state.viewHeight);
    if (pending && this.#parts.view.state.viewHeight > 0) {
      const index = this.#pendingRow(pending, layout);
      if (index >= 0) {
        const row = layout.rows[index];
        this.#bring(pending, row);
        if (pending.kind === 'frame' && pending.focus) this.#focusFrame = pending.id;
      }
      this.#pending = null;
    }
    const clamped = Math.min(max, Math.max(0, this.state.top));
    if (clamped !== this.state.top) {
      // The grid grew or shrank at its end: the heading gone to is still the one chosen.
      const aimed = this.aimed;
      this.set(clamped);
      if (aimed !== null) this.#aimed = { id: aimed, top: this.state.top };
    }
    if (pending?.kind === 'heading' && pending.align === 'top') this.#aimed = { id: pending.id, top: this.state.top };
    // The fold into piles is in place: remember where, to tell later whether the reader moved.
    if (pending && this.#parts.view.state.viewHeight > 0) this.#parts.folds.applied(pending);
  }

  onScroll = (): void => {
    if (this.#frame) return;
    this.#frame = requestAnimationFrame(() => {
      this.#frame = 0;
      this.sync();
    });
  };
}
