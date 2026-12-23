/* Marks in words: their kind, their step, and how many there are. */
import type { DocumentModel } from '../core/model.js';
import { countByKind, describeCounts, stepOf, type Mark, type PlacedMarks, type ResolvedKind } from './logic.js';

/** The kind of a mark, settled. */
export function kindOf(placed: PlacedMarks | null, mark: Mark): ResolvedKind {
  return placed?.kindOf.get(mark.kind) ?? { kind: mark.kind, name: mark.kind, tone: 'neutral', style: 'tag', rank: 0, hidden: false };
}

/** "3 marks: 2 open, 1 later", or "" without marks. */
export function marksPhrase(placed: PlacedMarks | null, marks: readonly Mark[]): string {
  if (marks.length === 0 || !placed) return '';
  return `${marks.length} ${marks.length === 1 ? 'mark' : 'marks'}: ${describeCounts(countByKind(marks, placed))}`;
}

/** "step 2 of 3" for a mark on a step, or "". */
export function stepPhrase(model: DocumentModel | null, mark: Mark): string {
  const step = stepOf(mark);
  const frame = step === null || !model ? null : model.frames.find((f) => f.name === mark.label);
  return step === null || !frame ? '' : `step ${step + 1} of ${frame.pages.length}`;
}

/** One line about a mark: its kind, its step and its text. */
export function markLine(placed: PlacedMarks | null, model: DocumentModel | null, mark: Mark): string {
  const step = stepPhrase(model, mark);
  return `${kindOf(placed, mark).name}${step ? ` (${step})` : ''}${mark.text ? `: ${mark.text}` : ''}`;
}
