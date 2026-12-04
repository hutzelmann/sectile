/**
 * Compares two versions of a deck, slide by slide. Slides are matched by what is on them,
 * not by their position or page label, so one inserted slide does not flag all that follow.
 * Pure data in, pure data out.
 */

/** What became of a slide of the current version, seen from the base version. */
export type ChangeStatus = 'same' | 'changed' | 'added' | 'moved';

/** What a slide is compared by. */
export interface SlideSignature {
  title: string | null;
  /** Slide text after {@link normalizeText}. */
  text: string;
}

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

/** Share of common words from which two unmatched slides count as one slide that was edited. */
export const SIMILARITY_THRESHOLD = 0.5;

const SYMBOL = /[^\p{L}\p{N}]/u;
const EDGES = /^[\s.,;!?()[\]{}"']+|[\s.,;!?()[\]{}"']+$/g;

/**
 * The page labels that count as label tokens: those with a character that is neither a
 * letter nor a digit, such as `3:02`. A plain `3` is too likely to be an ordinary word.
 */
export function labelTokens(labels: Iterable<string>): Set<string> {
  const tokens = new Set<string>();
  for (const label of labels) if (SYMBOL.test(label)) tokens.add(label);
  return tokens;
}

/**
 * A citation by number: `[41]`, a list `[41, 42]` or a range `[41–43]`, standing as its own
 * word. Before it the start of the text, white space or `(`; after it no letter and no digit.
 * No white space before a comma (`[1 , 25]` is an interval) and no hyphen (`[0-9]` is a
 * character class), so numbers in brackets that hang on a word, such as `key[0]`, are none.
 */
const CITATION = /(?<=^|[\s(])\[\d+(?:(?:,\s*|–)\d+)*\](?![\p{L}\p{N}])/gu;

/**
 * The numbers of citations as placeholders: `[41]` becomes `[#]`, `[41, 42]` becomes `[#, #]`.
 * A new reference early in a deck shifts the numbers of all later citations, which is no
 * change of their slides. How many numbers a citation holds still counts.
 */
export function maskCitations(text: string): string {
  return text.replace(CITATION, (citation) => citation.replace(/\d+/g, '#').replace(/,\s*/g, ', '));
}

/**
 * Slide text for comparing: words separated by single spaces, without the page labels of
 * the slide's own document and with the numbers of citations masked. Slides print their label
 * and overview slides list the labels of sections; these shift when a slide is inserted, which
 * is no change of the slide. So do the numbers of citations when a reference is added.
 */
export function normalizeText(text: string, tokens: ReadonlySet<string>): string {
  const words: string[] = [];
  for (const word of maskCitations(text).split(/\s+/)) {
    if (word === '') continue;
    if (tokens.size > 0) {
      const bare = word.replace(EDGES, '');
      if (tokens.has(bare)) continue;
      // A range of labels, as in "3:02–3:07".
      const parts = bare.split(/[-–—]/);
      if (parts.length === 2 && tokens.has(parts[0]) && tokens.has(parts[1])) continue;
    }
    words.push(word);
  }
  return words.join(' ');
}

/** Signatures for the frames of one document, given the text of each frame. */
export function slideSignatures(
  frames: readonly { label: string; title: string | null }[],
  texts: readonly (string | undefined)[],
): SlideSignature[] {
  const tokens = labelTokens(frames.map((frame) => frame.label));
  return frames.map((frame, i) => ({
    title: frame.title === null ? null : normalizeText(frame.title, tokens),
    text: dropOwnLabel(normalizeText(texts[i] ?? '', tokens), tokens.has(frame.label) ? null : frame.label),
  }));
}

/**
 * A slide numbered with a plain `12` prints that number too. Other slides may hold the
 * word `12` for good reasons, so only the slide's own label goes, and only once: at the
 * very start if it stands there, else where it occurs last.
 */
function dropOwnLabel(text: string, label: string | null): string {
  if (label === null || label === '') return text;
  const words = text.split(' ');
  const at = words[0] === label ? 0 : words.lastIndexOf(label);
  if (at < 0) return text;
  words.splice(at, 1);
  return words.join(' ');
}

const keyOf = (signature: SlideSignature): string => `${signature.title ?? ''}\u0000${signature.text}`;

/** A slide without title and text says nothing about itself; it is matched by position only. */
const isBlank = (signature: SlideSignature): boolean => signature.title === null && signature.text === '';

function wordsOf(text: string): Set<string> {
  return new Set(text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((word) => word !== ''));
}

/** Words in both texts divided by words in either (Jaccard), 0 to 1. Two empty texts give 0. */
export function textSimilarity(a: string, b: string): number {
  return jaccard(wordsOf(a), wordsOf(b));
}

function jaccard(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let common = 0;
  for (const word of a) if (b.has(word)) common++;
  return common / (a.size + b.size - common);
}

/** Pairs of equal keys, in order, as many as possible (longest common subsequence). */
function commonSubsequence(a: readonly string[], b: readonly string[]): [number, number][] {
  const pairs: [number, number][] = [];
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) {
    pairs.push([start, start]);
    start++;
  }
  let endA = a.length;
  let endB = b.length;
  const tail: [number, number][] = [];
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) tail.push([--endA, --endB]);
  const n = endA - start;
  const m = endB - start;
  if (n > 0 && m > 0) {
    const width = m + 1;
    const table = new Uint32Array((n + 1) * width);
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        table[i * width + j] = a[start + i] === b[start + j]
          ? table[(i + 1) * width + j + 1] + 1
          : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
      }
    }
    for (let i = 0, j = 0; i < n && j < m;) {
      if (a[start + i] === b[start + j]) pairs.push([start + i++, start + j++]);
      else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) i++;
      else j++;
    }
  }
  for (let i = tail.length - 1; i >= 0; i--) pairs.push(tail[i]);
  return pairs;
}

/**
 * Compares the slides of a base version with those of the current version.
 *
 * Slides with equal title and text, in the same order, are `same`. What lies between two
 * such anchors is paired old with new by equal title or by similar text: `changed`. A
 * leftover new slide whose exact content is among the leftover old ones stands elsewhere
 * now: `moved`. The rest is `added`, and what is left of the base is removed.
 */
export function diffSlides(base: readonly SlideSignature[], current: readonly SlideSignature[]): DeckDiff {
  const status: ChangeStatus[] = current.map(() => 'added');
  const baseOf: number[] = current.map(() => -1);
  const taken: boolean[] = base.map(() => false);
  const baseKeys = base.map(keyOf);
  const currentKeys = current.map(keyOf);
  const match = (old: number, now: number, kind: ChangeStatus) => {
    status[now] = kind;
    baseOf[now] = old;
    taken[old] = true;
  };

  const anchors = commonSubsequence(baseKeys, currentKeys);
  for (const [old, now] of anchors) match(old, now, 'same');

  // Between two anchors: slides that were edited in place.
  const words = new Map<SlideSignature, Set<string>>();
  const bag = (signature: SlideSignature): Set<string> => {
    let set = words.get(signature);
    if (!set) words.set(signature, set = wordsOf(signature.text));
    return set;
  };
  let fromOld = 0;
  let fromNow = 0;
  for (const [old, now] of [...anchors, [base.length, current.length] as [number, number]]) {
    const candidates: { old: number; now: number; score: number }[] = [];
    for (let i = fromOld; i < old; i++) {
      for (let j = fromNow; j < now; j++) {
        const sameTitle = base[i].title !== null && base[i].title === current[j].title;
        const similarity = jaccard(bag(base[i]), bag(current[j]));
        // Two blank slides at the same place are one slide whose picture may have changed.
        const blank = isBlank(base[i]) && isBlank(current[j]);
        if (sameTitle || blank || similarity >= SIMILARITY_THRESHOLD) {
          candidates.push({ old: i, now: j, score: similarity + (sameTitle ? 1 : 0) });
        }
      }
    }
    // Best pairs first; among equals the earlier slides, so the result does not depend on chance.
    candidates.sort((a, b) => b.score - a.score || a.old - b.old || a.now - b.now);
    for (const { old: i, now: j } of candidates) {
      if (!taken[i] && baseOf[j] === -1) match(i, j, 'changed');
    }
    fromOld = old + 1;
    fromNow = now + 1;
  }

  // Leftover new slides whose exact content is among the leftover old ones: moved.
  const leftover = new Map<string, number[]>();
  base.forEach((signature, i) => {
    if (taken[i] || isBlank(signature)) return;
    const list = leftover.get(baseKeys[i]);
    if (list) list.push(i);
    else leftover.set(baseKeys[i], [i]);
  });
  current.forEach((_, j) => {
    if (baseOf[j] !== -1) return;
    const old = leftover.get(currentKeys[j])?.shift();
    if (old !== undefined) match(old, j, 'moved');
  });

  // What is left of the base is gone. Each such slide remembers the current slide it followed.
  const nowOf: number[] = base.map(() => -1);
  baseOf.forEach((old, now) => {
    if (old !== -1 && status[now] !== 'moved') nowOf[old] = now;
  });
  const removed: RemovedSlide[] = [];
  let after = -1;
  base.forEach((_, i) => {
    if (nowOf[i] !== -1) after = Math.max(after, nowOf[i]);
    else if (!taken[i]) removed.push({ base: i, after });
  });
  return { status, baseOf, removed };
}

/**
 * The same comparison with further slides marked `changed`: those whose text is equal but
 * whose picture differs. Only slides that are `same` are touched.
 */
export function withVisualChanges(diff: DeckDiff, frames: Iterable<number>): DeckDiff {
  const status = [...diff.status];
  for (const index of frames) if (status[index] === 'same') status[index] = 'changed';
  return { ...diff, status };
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

// ---------------------------------------------------------------- carrying state over

/**
 * Where the slides of an old version are in a new one, for what the reader had selected,
 * folded or in view: for each old frame the index of the new frame, or -1 when it is gone.
 * A slide is found by label and title together, else by a title that only one slide has on
 * either side (its label shifted), else by its label alone (its title changed).
 */
export function carryOver(
  old: readonly { label: string; title: string | null }[],
  now: readonly { label: string; title: string | null }[],
): number[] {
  const target: number[] = old.map(() => -1);
  const used: boolean[] = now.map(() => false);
  const pass = (keyOf: (frame: { label: string; title: string | null }) => string | null, unique: boolean) => {
    const places = new Map<string, number[]>();
    now.forEach((frame, j) => {
      const key = used[j] ? null : keyOf(frame);
      if (key === null) return;
      const list = places.get(key);
      if (list) list.push(j);
      else places.set(key, [j]);
    });
    const wanted = new Map<string, number>();
    old.forEach((frame, i) => {
      const key = target[i] === -1 ? keyOf(frame) : null;
      if (key !== null) wanted.set(key, (wanted.get(key) ?? 0) + 1);
    });
    old.forEach((frame, i) => {
      const key = target[i] === -1 ? keyOf(frame) : null;
      const list = key === null ? undefined : places.get(key);
      if (!list || list.length === 0) return;
      if (unique && (wanted.get(key!) !== 1 || list.length !== 1)) return;
      const j = list.shift()!;
      target[i] = j;
      used[j] = true;
    });
  };
  pass((frame) => `${frame.label}\u0000${frame.title ?? ''}`, false);
  pass((frame) => frame.title, true);
  pass((frame) => frame.label, false);
  return target;
}

// ---------------------------------------------------------------- pictures

/** Columns and rows of the grid a small rendering of a slide is reduced to. */
export const PICTURE_GRID = { columns: 16, rows: 9 } as const;

/**
 * How far two pictures of a slide may differ and still count as equal. A cell is the mean
 * brightness (0 to 255) of a sixteenth by a ninth of the slide. A page number whose digits
 * changed moves one or two cells by a few steps; a replaced figure moves many by far more.
 */
export const PICTURE_TOLERANCE = { cell: 12, total: 40 } as const;

/**
 * Reduces RGBA pixels to a coarse grid of mean brightness, one byte per cell, row by row.
 * Two renderings of the same slide give nearly the same grid; see {@link picturesDiffer}.
 */
export function pictureSignature(
  rgba: ArrayLike<number>, width: number, height: number,
  columns: number = PICTURE_GRID.columns, rows: number = PICTURE_GRID.rows,
): Uint8Array {
  const sums = new Float64Array(columns * rows);
  const counts = new Uint32Array(columns * rows);
  for (let y = 0; y < height; y++) {
    const row = Math.min(rows - 1, Math.floor((y * rows) / height));
    for (let x = 0; x < width; x++) {
      const cell = row * columns + Math.min(columns - 1, Math.floor((x * columns) / width));
      const at = (y * width + x) * 4;
      sums[cell] += 0.299 * rgba[at] + 0.587 * rgba[at + 1] + 0.114 * rgba[at + 2];
      counts[cell]++;
    }
  }
  const grid = new Uint8Array(columns * rows);
  for (let i = 0; i < grid.length; i++) grid[i] = counts[i] ? Math.round(sums[i] / counts[i]) : 0;
  return grid;
}

/**
 * True when two picture signatures differ by more than the tolerance: one cell by more
 * than `cell`, or all cells together by more than `total`.
 */
export function picturesDiffer(
  a: Uint8Array, b: Uint8Array, tolerance: { cell: number; total: number } = PICTURE_TOLERANCE,
): boolean {
  if (a.length !== b.length) return true;
  let total = 0;
  for (let i = 0; i < a.length; i++) {
    const delta = Math.abs(a[i] - b[i]);
    if (delta > tolerance.cell) return true;
    total += delta;
  }
  return total > tolerance.total;
}
