/* What the marks extension holds: the host's marks, placed on the slides shown. */
import { findFrame, type DocumentModel } from '../core/model.js';
import type { ViewerContext } from '../viewer/extension.js';
import {
  marksInRange, marksOnStep, placeMarks, resolveKinds, shownMarks, stepOf, type Mark, type MarkKind, type MarkTone, type PlacedMarks,
} from './logic.js';
import { kindOf } from './phrases.js';

/** Detail of the `mark` event: the mark the reader activated. */
export interface MarkDetail {
  id: string | number;
  /** Page label of its slide. */
  label: string;
  /** 0-based overlay step, or null for a mark on the whole slide. */
  step: number | null;
  kind: string;
  tone: MarkTone;
  text: string;
}

/** Detail of the `markkinds` event. */
export interface MarkKindsDetail {
  /** The kinds now switched off, in the order of the legend. */
  hidden: string[];
}

/** The slide whose list of marks is open, with the step its card shows (null: all steps). */
export interface ListedMarks { frame: number; step: number | null; key: string }

/** What the reader sees of the marks, worked out from the placed ones. */
interface Seen {
  placed: PlacedMarks | null;
  /** The shown marks of each slide that has any, the most important kind first. */
  shown: ReadonlyMap<number, Mark[]>;
  /** The slides with shown marks, in order. */
  frames: readonly number[];
}

/** What the host set, or null when it is no list. */
const arrayOr = <T>(value: readonly T[] | null): readonly T[] | null => (Array.isArray(value) ? value as readonly T[] : null);

export class MarkState {
  ctx: ViewerContext | null = null;
  list: readonly Mark[] | null = null;
  legend: readonly MarkKind[] | null = null;
  only = false;
  hiddenKinds: ReadonlySet<string> = new Set();
  /** The slide the reader last stepped to with "next mark". */
  cursor: number | null = null;
  listed: ListedMarks | null = null;
  /** The list was just opened and is to take the focus. */
  focusList = false;
  /** Kinds met so far; a legend's `hidden` counts only at the first meeting. */
  readonly #met = new Set<string>();
  #seen: Seen | null = null;
  #model: DocumentModel | null = null;

  /** The marks are placed anew when they are next read. */
  stale(): void {
    this.#seen = null;
  }

  /** The host's marks or legend are others. */
  changed(): void {
    this.stale();
    // With "only marked" the grid holds other slides afterwards: keep the place.
    this.ctx?.refresh({ keepPlace: this.only });
  }

  #place(): Seen {
    const model = this.ctx?.deck?.model ?? null;
    if (this.#seen && model === this.#model) return this.#seen;
    this.#model = model;
    const marks = arrayOr(this.list);
    const legend = arrayOr(this.legend);
    const switched = this.#meet(marks ?? [], legend);
    const placed = marks && model ? placeMarks(model.frames, marks, legend) : null;
    const shown = placed ? shownMarks(placed, this.hiddenKinds) : new Map<number, Mark[]>();
    this.#seen = {
      placed,
      shown,
      frames: [...shown.keys()].sort((a, b) => a - b),
    };
    const seen = this.#seen;
    if (switched) this.ctx?.emit('markkinds', { hidden: this.ordered(this.hiddenKinds) });
    return seen;
  }

  /** Switches off the kinds that the legend hides and that were not met before; true when it did. */
  #meet(marks: readonly Mark[], legend: readonly MarkKind[] | null): boolean {
    let hidden: Set<string> | null = null;
    for (const kind of resolveKinds(marks, legend)) {
      if (this.#met.has(kind.kind)) continue;
      this.#met.add(kind.kind);
      if (kind.hidden && !this.hiddenKinds.has(kind.kind)) (hidden ??= new Set(this.hiddenKinds)).add(kind.kind);
    }
    if (!hidden) return false;
    this.hiddenKinds = hidden;
    this.cursor = null;
    this.listed = null;
    return true;
  }

  get placed(): PlacedMarks | null {
    return this.#place().placed;
  }

  get shown(): ReadonlyMap<number, Mark[]> {
    return this.#place().shown;
  }

  get frames(): readonly number[] {
    return this.#place().frames;
  }

  /** The kinds in the order of the legend; the ones without a known place last. */
  ordered(kinds: ReadonlySet<string>): string[] {
    const order = this.placed?.kinds ?? resolveKinds(arrayOr(this.list) ?? [], this.legend);
    const known = order.map((entry) => entry.kind).filter((kind) => kinds.has(kind));
    return [...known, ...[...kinds].filter((kind) => !known.includes(kind))];
  }

  /** Switches kinds off and on; true when that changed something. */
  setHidden(next: Set<string>): void {
    const before = this.hiddenKinds;
    if (next.size === before.size && [...next].every((kind) => before.has(kind))) return;
    this.hiddenKinds = next;
    this.cursor = null;
    this.listed = null;
    this.ctx?.panel(null);
    this.ctx?.emit('markkinds', { hidden: this.ordered(next) });
    // Cards gain or lose flags, and with "only marked" the grid changes: keep the place.
    this.changed();
  }

  in(range: string): Mark[] {
    const model = this.ctx?.deck?.model;
    const placed = this.placed;
    if (!model || !placed || typeof range !== 'string') return [];
    return marksInRange(model.frames, placed, range);
  }

  /** The shown marks of a card: those on the slide and, where it shows one step, those on that step. */
  ofCard(frame: number, step: number | null): Mark[] {
    const all = this.shown.get(frame);
    if (!all) return [];
    return step === null ? all : marksOnStep(all, step);
  }

  /**
   * Tells the host page that the reader activated a mark. Unless the host cancels it, the
   * viewer goes to the slide and marks it; in the lightbox the slide is already shown.
   */
  activate(mark: Mark): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const detail: MarkDetail = {
      id: mark.id, label: mark.label, step: stepOf(mark), kind: mark.kind,
      tone: kindOf(this.placed, mark).tone, text: mark.text ?? '',
    };
    const go = ctx.emit('mark', detail, true);
    this.listed = null;
    ctx.panel(null);
    if (!go || ctx.lightbox) return;
    const model = ctx.deck?.model;
    const frame = model ? findFrame(model, mark.label) : null;
    if (frame) ctx.reveal(frame.index, { mark: true });
  }
}
