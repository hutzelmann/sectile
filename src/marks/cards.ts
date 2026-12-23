/* What marks draw: on a card the strip, the stripes of a hatched kind and the tag; on a folded
 * part the strip and the number. */
import type { Decoration, Piece, Target } from '../viewer/extension.js';
import { countByKind, describeCounts, kindsAmong, type Mark, type PlacedMarks, type ResolvedKind } from './logic.js';
import { toggleList } from './list.js';
import { markLine, marksPhrase } from './phrases.js';
import type { MarkState } from './state.js';

type Slide = Extract<Target, { kind: 'slide' }>;
type Group = Extract<Target, { kind: 'group' }>;

/** Names the number of marks on each place that has one; a group's name has none. */
const COUNT_IDS = { pile: 'pile-marks', tab: 'folder-marks', row: 'heading-marks', name: null } as const;

/** The strip along the left edge of a card or pile: a segment per kind, at most three. */
function stripPiece(kinds: readonly ResolvedKind[]): Piece {
  return {
    at: 'strip', class: 'mark-strip', data: { testid: 'mark-strip' },
    parts: kinds.slice(0, 3).map((kind) => ({
      at: 'strip', element: 'i', class: `tone-${kind.tone}`, data: { kind: kind.kind },
    })),
  };
}

/** Stripes over the picture for the most important hatched kind; a small card has no name in them. */
function hatchPiece(kinds: readonly ResolvedKind[], small: boolean): Piece[] {
  const kind = kinds.find((each) => each.style === 'hatch');
  if (!kind) return [];
  return [{
    at: 'picture', class: `mark-hatch tone-${kind.tone}`, data: { testid: 'mark-hatch', kind: kind.kind },
    parts: small ? [] : [{ at: 'picture', class: 'mark-hatch-name', text: kind.name }],
  }];
}

/**
 * The tag in a card's caption: the name of its most important kind and how many more marks
 * the slide holds. With one mark a press activates it; with several it opens their list.
 */
function tagPiece(state: MarkState, target: Slide, marks: readonly Mark[], kind: ResolvedKind): Piece {
  const { frame, step } = target;
  const placed: PlacedMarks | null = state.placed;
  const model = state.ctx?.deck?.model ?? null;
  const several = marks.length > 1;
  const key = `${frame.index}-${step ?? 'w'}`;
  const line = (mark: Mark) => markLine(placed, model, mark);
  return {
    at: 'caption', class: `marktag tone-${kind.tone}`, data: { testid: 'mark-tag', fk: `m${key}` },
    label: several ? `${marksPhrase(placed, marks)}. Show them` : line(marks[0]),
    title: marks.map(line).join('\n'),
    expanded: several ? state.ctx?.openPanel === 'list' && state.listed?.key === key : undefined,
    press: (event) => {
      // Not every browser focuses a pressed button; the list gives the focus back to it.
      (event.currentTarget as HTMLElement).focus({ preventScroll: true });
      if (several) toggleList(state, { frame: frame.index, step, key });
      else state.activate(marks[0]);
    },
    parts: [{
      at: 'caption', class: 'marktag-text', text: several ? `${kind.name} ` : kind.name,
      parts: several ? [{ at: 'caption', element: 'b', class: 'more', text: `+${marks.length - 1}` }] : [],
    }],
  };
}

export function decorateSlide(state: MarkState, target: Slide): Decoration | null {
  const marks = state.ofCard(target.frame.index, target.step);
  const placed = state.placed;
  if (marks.length === 0 || !placed) return null;
  const kinds = kindsAmong(marks, placed);
  return {
    data: { marks: kinds.map((kind) => kind.kind).join(' ') },
    label: describeCounts(countByKind(marks, placed)),
    pieces: [stripPiece(kinds), ...hatchPiece(kinds, target.small), tagPiece(state, target, marks, kinds[0])],
  };
}

/** The number of shown marks a folded part holds, after its number of slides. */
function countPiece(placed: PlacedMarks, marks: readonly Mark[], testid: string): Piece {
  return {
    at: 'caption', class: `mark-count tone-${kindsAmong(marks, placed)[0]?.tone ?? 'neutral'}`, data: { testid },
    title: marksPhrase(placed, marks), icon: 'flag', text: String(marks.length),
  };
}

export function decorateGroup(state: MarkState, target: Group): Decoration | null {
  const placed = state.placed;
  if (!placed || state.shown.size === 0) return null;
  const marks = target.frames.flatMap((frame) => state.shown.get(frame.index) ?? []);
  if (marks.length === 0 || (!target.folded && target.as !== 'pile')) return null;
  const testid = COUNT_IDS[target.as];
  return {
    label: marksPhrase(placed, marks),
    pieces: [
      ...(target.as === 'pile' ? [stripPiece(kindsAmong(marks, placed))] : []),
      ...(testid ? [countPiece(placed, marks, testid)] : []),
    ],
  };
}

/** The tone of the most important shown mark of a card or pile on the map, as a CSS value. */
export function mapColour(state: MarkState, target: Target): string | null {
  const placed = state.placed;
  if (!placed) return null;
  const marks = target.kind === 'slide'
    ? state.ofCard(target.frame.index, target.step)
    : target.frames.flatMap((frame) => state.shown.get(frame.index) ?? []);
  return marks.length > 0 ? `var(--sectile-tone-${kindsAmong(marks, placed)[0].tone})` : null;
}
