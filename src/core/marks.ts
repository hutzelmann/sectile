/**
 * Marks a host page lays over slides: placing them on frames by page label (and step),
 * their kinds in the order of a legend, and counts per kind and per heading.
 * Pure data in, pure data out. The viewer knows nothing of what a mark stands for.
 */
import type { DocumentModel, Frame, Heading } from './model.js';
import { parseRanges } from './selection.js';

/** The fixed palette a kind takes its colour from. */
export type MarkTone = 'neutral' | 'info' | 'success' | 'warning' | 'error';
export const MARK_TONES: readonly MarkTone[] = ['neutral', 'info', 'success', 'warning', 'error'];

/**
 * How a kind is drawn on a card: `tag`, the strip and the tag only; `hatch`, besides them
 * stripes over the picture with the kind's name, for a slide about to change.
 */
export type MarkStyle = 'tag' | 'hatch';

/** A mark of the host page on a slide, or on one overlay step of it. */
export interface Mark {
  /** The host's own name of the mark; given back unchanged. */
  id: string | number;
  /** PDF page label of the slide. */
  label: string;
  /** Names an entry of the legend (`markKinds`). */
  kind: string;
  /** Plain text, shown in tooltips, lists and the lightbox. */
  text?: string;
  /** 0-based overlay step of the slide; without it the mark is on the whole slide. */
  step?: number;
}

/** An entry of the legend: what a kind is called and how it looks. */
export interface MarkKind {
  kind: string;
  /** The word on tags and in the bar; defaults to `kind`. */
  name?: string;
  tone?: MarkTone;
  /** How its cards look; default `tag`. Any other value counts as `tag`. */
  style?: MarkStyle;
  /** Switched off the first time the viewer meets this kind. */
  hidden?: boolean;
}

/** A kind as the viewer uses it: name and tone settled, and its rank (0 = most important). */
export interface ResolvedKind {
  kind: string;
  name: string;
  tone: MarkTone;
  style: MarkStyle;
  rank: number;
  /** True when the legend switches it off at the first meeting. */
  hidden: boolean;
}

/** Marks placed on the frames of one model. */
export interface PlacedMarks {
  /** The kinds: the legend's, then the ones only marks name, in order of first use. */
  kinds: ResolvedKind[];
  /** Kind by its name. */
  kindOf: Map<string, ResolvedKind>;
  /**
   * The marks of each frame that has any: those on the slide first, then those on a step by
   * step; each in the order given.
   */
  byFrame: Map<number, Mark[]>;
  /** Marks whose label is no page label of the model, or whose step the slide does not have. */
  unplaced: Mark[];
  /** Placed marks per kind. */
  counts: Map<string, number>;
}

/** The step of a mark, or null for a mark on the whole slide. */
export function stepOf(mark: Mark): number | null {
  return typeof mark.step === 'number' ? mark.step : null;
}

function isTone(tone: unknown): tone is MarkTone {
  return typeof tone === 'string' && (MARK_TONES as readonly string[]).includes(tone);
}

/** The kinds of a legend and of a list of marks, in order: the legend's first. */
export function resolveKinds(marks: readonly Mark[], legend: readonly MarkKind[] | null | undefined): ResolvedKind[] {
  const kinds: ResolvedKind[] = [];
  const seen = new Set<string>();
  for (const entry of legend ?? []) {
    if (!entry || typeof entry.kind !== 'string' || seen.has(entry.kind)) continue;
    seen.add(entry.kind);
    kinds.push({
      kind: entry.kind,
      name: typeof entry.name === 'string' && entry.name !== '' ? entry.name : entry.kind,
      tone: isTone(entry.tone) ? entry.tone : 'neutral',
      style: entry.style === 'hatch' ? 'hatch' : 'tag',
      rank: kinds.length,
      hidden: entry.hidden === true,
    });
  }
  for (const mark of marks) {
    if (seen.has(mark.kind)) continue;
    seen.add(mark.kind);
    kinds.push({ kind: mark.kind, name: mark.kind, tone: 'neutral', style: 'tag', rank: kinds.length, hidden: false });
  }
  return kinds;
}

/** A mark the viewer can take: an object with a string label and a string kind. */
function usable(mark: unknown): mark is Mark {
  if (!mark || typeof mark !== 'object') return false;
  const { label, kind } = mark as Mark;
  return typeof label === 'string' && typeof kind === 'string';
}

/**
 * Puts marks on the frames of a model. A label names the first frame that has it, as
 * `goTo` does. A step must be a whole number from 0 to the frame's last step.
 */
export function placeMarks(
  frames: readonly Pick<Frame, 'label' | 'pages'>[],
  marks: readonly Mark[],
  legend: readonly MarkKind[] | null | undefined,
): PlacedMarks {
  const valid = marks.filter(usable);
  const kinds = resolveKinds(valid, legend);
  const kindOf = new Map(kinds.map((kind) => [kind.kind, kind]));
  const first = new Map<string, number>();
  frames.forEach((frame, index) => {
    if (!first.has(frame.label)) first.set(frame.label, index);
  });
  const slide = new Map<number, Mark[]>();
  const steps = new Map<number, Mark[]>();
  const unplaced: Mark[] = [];
  const counts = new Map<string, number>();
  for (const mark of valid) {
    const index = first.get(mark.label);
    const step = mark.step;
    const hasStep = step !== undefined && step !== null;
    if (index === undefined
      || (hasStep && !(Number.isInteger(step) && step >= 0 && step < frames[index].pages.length))) {
      unplaced.push(mark);
      continue;
    }
    const into = hasStep ? steps : slide;
    const list = into.get(index);
    if (list) list.push(mark);
    else into.set(index, [mark]);
    counts.set(mark.kind, (counts.get(mark.kind) ?? 0) + 1);
  }
  const byFrame = new Map<number, Mark[]>();
  const indices = [...new Set([...slide.keys(), ...steps.keys()])].sort((a, b) => a - b);
  for (const index of indices) {
    const onSteps = [...(steps.get(index) ?? [])];
    // A stable sort keeps the given order within a step.
    onSteps.sort((a, b) => (a.step as number) - (b.step as number));
    byFrame.set(index, [...(slide.get(index) ?? []), ...onSteps]);
  }
  return { kinds, kindOf, byFrame, unplaced, counts };
}

/**
 * The marks of each frame that the reader sees: those of kinds not hidden, the most important
 * kind first, in the order of `byFrame` within a kind.
 */
export function shownMarks(placed: PlacedMarks, hidden: ReadonlySet<string>): Map<number, Mark[]> {
  const shown = new Map<number, Mark[]>();
  const rank = (mark: Mark) => placed.kindOf.get(mark.kind)?.rank ?? Number.MAX_SAFE_INTEGER;
  for (const [index, marks] of placed.byFrame) {
    const visible = marks.filter((mark) => !hidden.has(mark.kind));
    if (visible.length === 0) continue;
    shown.set(index, [...visible].sort((a, b) => rank(a) - rank(b)));
  }
  return shown;
}

/** The marks of one step of a frame: those on the slide and those on that step. */
export function marksOnStep(marks: readonly Mark[], step: number): Mark[] {
  return marks.filter((mark) => {
    const at = stepOf(mark);
    return at === null || at === step;
  });
}

/** The kinds among some marks, most important first, each once. */
export function kindsAmong(marks: readonly Mark[], placed: PlacedMarks): ResolvedKind[] {
  const kinds = new Map<string, ResolvedKind>();
  for (const mark of marks) {
    const kind = placed.kindOf.get(mark.kind);
    if (kind && !kinds.has(kind.kind)) kinds.set(kind.kind, kind);
  }
  return [...kinds.values()].sort((a, b) => a.rank - b.rank);
}

/** Counts per kind of some marks, in the order of the kinds. */
export function countByKind(marks: Iterable<Mark>, placed: PlacedMarks): { kind: ResolvedKind; count: number }[] {
  const counts = new Map<string, number>();
  for (const mark of marks) counts.set(mark.kind, (counts.get(mark.kind) ?? 0) + 1);
  return placed.kinds.filter((kind) => counts.has(kind.kind)).map((kind) => ({ kind, count: counts.get(kind.kind)! }));
}

/** "2 open, 1 in work": counts per kind in words. */
export function describeCounts(counts: readonly { kind: ResolvedKind; count: number }[]): string {
  return counts.map(({ kind, count }) => `${count} ${kind.name}`).join(', ');
}

/** The shown marks below each heading, sub-headings included, for the headings that have any. */
export function marksByHeading(
  model: Pick<DocumentModel, 'frames'>,
  shown: ReadonlyMap<number, readonly Mark[]>,
): Map<number, Mark[]> {
  const below = new Map<number, Mark[]>();
  for (const [index, marks] of shown) {
    for (let heading: Heading | null = model.frames[index]?.heading ?? null; heading; heading = heading.parent) {
      const list = below.get(heading.id);
      if (list) list.push(...marks);
      else below.set(heading.id, [...marks]);
    }
  }
  return below;
}

/**
 * The marks on the slides of a range text, all kinds, in document order: on each slide
 * those on the slide first, then those on a step.
 */
export function marksInRange(frames: readonly Pick<Frame, 'label'>[], placed: PlacedMarks, range: string): Mark[] {
  const indices = [...parseRanges(range, frames.map((frame) => frame.label))].sort((a, b) => a - b);
  return marksOfFrames(placed, indices);
}

/** The marks of these frames, in the order given. */
export function marksOfFrames(placed: PlacedMarks, indices: Iterable<number>): Mark[] {
  const marks: Mark[] = [];
  for (const index of indices) marks.push(...(placed.byFrame.get(index) ?? []));
  return marks;
}
