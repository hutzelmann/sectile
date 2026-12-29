/**
 * What a comparison of two versions of a deck says, slide by slide, and what a host page is
 * told of it. Pure data in, pure data out.
 */

/** What became of a slide of the current version, seen from the base version. */
export type ChangeStatus = 'same' | 'changed' | 'added' | 'moved';

/** A slide of the base version that the current version no longer has. */
export interface RemovedSlide {
  /** Index of the frame in the base version. */
  base: number;
  /** Index of the current frame it used to follow; -1 when it stood before all of them. */
  after: number;
}

export interface DeckDiff {
  /** One status per frame of the current version. */
  status: ChangeStatus[];
  /** The base frame each current frame was matched with; -1 for an added slide. */
  baseOf: number[];
  /** Slides that are gone, in the order of the base version. */
  removed: RemovedSlide[];
}

/** What a host page is told about the comparison. */
export interface ChangesSummary {
  counts: { same: number; changed: number; added: number; moved: number; removed: number };
  /** Page labels of the current version, by status, in document order. */
  changed: string[];
  added: string[];
  moved: string[];
  /** Slides that are gone: label and title in the base version, and the current slide they followed. */
  removed: { label: string; title: string | null; after: string | null }[];
}

export function summarizeChanges(
  diff: DeckDiff,
  current: readonly { label: string }[],
  base: readonly { label: string; title: string | null }[],
): ChangesSummary {
  const labels = (kind: ChangeStatus): string[] =>
    current.filter((_, i) => diff.status[i] === kind).map((frame) => frame.label);
  const changed = labels('changed');
  const added = labels('added');
  const moved = labels('moved');
  const removed = diff.removed.map((slide) => ({
    label: base[slide.base]?.label ?? '',
    title: base[slide.base]?.title ?? null,
    after: slide.after >= 0 ? (current[slide.after]?.label ?? null) : null,
  }));
  return {
    counts: {
      same: diff.status.length - changed.length - added.length - moved.length,
      changed: changed.length, added: added.length, moved: moved.length, removed: removed.length,
    },
    changed, added, moved, removed,
  };
}
