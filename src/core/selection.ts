/**
 * A selection of slides written as text: page labels, with runs of neighbouring slides as
 * ranges. `0:02-0:05, 1:03` means the slides 0:02 to 0:05 and the slide 1:03. The same
 * text goes into the address of the page and can be pasted into another program.
 */

/** Runs of neighbouring indices, as pairs of first and last. */
function runs(selected: Iterable<number>): [number, number][] {
  const sorted = [...new Set(selected)].sort((a, b) => a - b);
  const out: [number, number][] = [];
  for (const index of sorted) {
    const last = out[out.length - 1];
    if (last && index === last[1] + 1) last[1] = index;
    else out.push([index, index]);
  }
  return out;
}

/**
 * The selection as text. `labels` are the page labels of all slides in order, `selected`
 * the indices of the chosen ones. Two neighbours are written as two labels, three or more
 * as a range.
 */
export function formatRanges(labels: readonly string[], selected: Iterable<number>, separator = ', '): string {
  const parts: string[] = [];
  for (const [first, last] of runs(selected)) {
    if (first < 0 || last >= labels.length) continue;
    if (last === first) parts.push(labels[first]);
    else if (last === first + 1) parts.push(labels[first], labels[last]);
    else parts.push(`${labels[first]}-${labels[last]}`);
  }
  return parts.join(separator);
}

/**
 * The selection as a reader passes it on. Of one PDF it is the range of {@link formatRanges}. Of several
 * each PDF is named as the overview names it, with its own page labels, the PDFs in their order:
 * `Storage: 3, 7 · Processes: 2`. This is to be read, not read back: {@link parseRanges} takes the range.
 */
export function formatByPdf(pdfs: readonly { key: string; title: string | null }[], frames: readonly { name: string; source: number }[], selected: Iterable<number>): string {
  const names = frames.map((frame) => frame.name);
  if (pdfs.length < 2) return formatRanges(names, selected);
  // A name is the key of its PDF, a slash and the label the page has in that PDF.
  const own = frames.map((frame) => frame.name.slice(pdfs[frame.source].key.length + 1));
  const chosen = [...selected];
  return pdfs.flatMap((pdf, source) => {
    const range = formatRanges(own, chosen.filter((index) => frames[index]?.source === source));
    return range === '' ? [] : [`${pdf.title || pdf.key}: ${range}`];
  }).join(' · ');
}

/**
 * Reads a selection back. Unknown labels are skipped. A part that is itself a label is
 * taken as that slide, so labels may contain a hyphen; otherwise it is split at a hyphen
 * that leaves a known label on either side. A label that occurs more than once means its
 * first slide.
 */
export function parseRanges(text: string, labels: readonly string[]): Set<number> {
  const first = new Map<string, number>();
  labels.forEach((label, index) => {
    if (!first.has(label)) first.set(label, index);
  });
  const selected = new Set<number>();
  for (const raw of text.split(',')) {
    const part = raw.trim();
    if (part === '') continue;
    const single = first.get(part);
    if (single !== undefined) {
      selected.add(single);
      continue;
    }
    for (let at = part.indexOf('-'); at >= 0; at = part.indexOf('-', at + 1)) {
      const from = first.get(part.slice(0, at).trim());
      const to = first.get(part.slice(at + 1).trim());
      if (from === undefined || to === undefined) continue;
      for (let i = Math.min(from, to); i <= Math.max(from, to); i++) selected.add(i);
      break;
    }
  }
  return selected;
}

/**
 * The selection after a click, as in a file manager. A plain click selects the slide
 * alone; with `toggle` (Ctrl) it is added or removed; with `extend` (Shift) everything
 * from the anchor to it is selected, among the slides in `order` (those shown). Returns the
 * new selection and the anchor for the next Shift click.
 */
export function clickSelection(
  current: ReadonlySet<number>,
  anchor: number | null,
  target: number,
  mode: { toggle: boolean; extend: boolean },
  order: readonly number[],
): { selected: Set<number>; anchor: number } {
  if (mode.extend && anchor !== null) {
    const from = order.indexOf(anchor);
    const to = order.indexOf(target);
    if (from >= 0 && to >= 0) {
      // Ctrl+Shift adds the range to what is selected; Shift alone replaces it.
      const selected = new Set(mode.toggle ? current : []);
      for (let i = Math.min(from, to); i <= Math.max(from, to); i++) selected.add(order[i]);
      return { selected, anchor };
    }
  }
  if (mode.toggle) {
    const selected = new Set(current);
    if (selected.has(target)) selected.delete(target);
    else selected.add(target);
    return { selected, anchor: target };
  }
  return { selected: new Set([target]), anchor: target };
}

/** Where a key moves the selection, seen from the slide it was moved to last. */
export type SelectionMove =
  | 'left' | 'right' | 'up' | 'down' | 'home' | 'end' | 'rowStart' | 'rowEnd' | 'pageUp' | 'pageDown'
  | 'previousSection' | 'nextSection' | 'previousChapter' | 'nextChapter';

/** What the moves go by: the grid as it is laid out, and where sections and chapters start. */
export interface SelectionGround {
  /**
   * The rows of tiles from top to bottom, each with the slide in every column, null where
   * a column holds no slide (a pile, a placeholder).
   */
  rows: readonly (readonly (number | null)[])[];
  /** Slides that are the first shown of their section, and of their chapter. */
  sectionStarts: ReadonlySet<number>;
  chapterStarts: ReadonlySet<number>;
  /** Rows a page key moves by; at least 1. */
  pageRows: number;
}

/**
 * The slide a key moves to from `from`, or null when there is none that way (the first slide
 * has none to its left) or `from` has no tile. Left and right follow the reading order across
 * rows; `rowStart` and `rowEnd` go to the first and last slide of the row `from` stands in; up and down keep the column, or take the nearest slide of the row where that column is
 * empty, and pass rows without slides. A page key moves by `pageRows` rows and stops at the
 * first or last row. A section key goes to the first slide of the section before or after;
 * from the middle of a section, back goes to its own first slide.
 */
export function moveTarget(from: number, move: SelectionMove, ground: SelectionGround): number | null {
  const order: number[] = [];
  const place = new Map<number, { first: [number, number]; last: [number, number] }>();
  ground.rows.forEach((row, r) => row.forEach((slide, c) => {
    if (slide === null) return;
    const known = place.get(slide);
    if (known) known.last = [r, c];
    else { place.set(slide, { first: [r, c], last: [r, c] }); order.push(slide); }
  }));
  const at = order.indexOf(from);
  if (at < 0) return null;
  const pick = (index: number): number | null => (index >= 0 && index < order.length && index !== at ? order[index] : null);
  /** The slide of a row nearest to a column. */
  const inRow = (r: number, column: number): number | null => {
    let best: number | null = null;
    let distance = Infinity;
    ground.rows[r].forEach((slide, c) => {
      if (slide !== null && slide !== from && Math.abs(c - column) < distance) { best = slide; distance = Math.abs(c - column); }
    });
    return best;
  };
  /** Moves by `count` rows that hold another slide, as far as there are any. */
  const byRows = (direction: 1 | -1, count: number): number | null => {
    const [row, column] = direction > 0 ? place.get(from)!.last : place.get(from)!.first;
    let found: number | null = null;
    let left = count;
    for (let r = row + direction; r >= 0 && r < ground.rows.length && left > 0; r += direction) {
      const slide = inRow(r, column);
      if (slide === null) continue;
      found = slide;
      left--;
    }
    return found;
  };
  const start = (starts: ReadonlySet<number>, direction: 1 | -1): number | null => {
    for (let i = at + direction; i >= 0 && i < order.length; i += direction) if (starts.has(order[i])) return order[i];
    // Before the first start there is only the first slide.
    return direction < 0 ? pick(0) : null;
  };
  /** The first or last slide of the row that `from` begins in; null where `from` is that slide. */
  const rowEdge = (last: boolean): number | null => {
    const slides = ground.rows[place.get(from)!.first[0]].filter((slide): slide is number => slide !== null);
    const edge = last ? slides[slides.length - 1] : slides[0];
    return edge === from ? null : edge;
  };
  switch (move) {
    case 'rowStart': return rowEdge(false);
    case 'rowEnd': return rowEdge(true);
    case 'left': return pick(at - 1);
    case 'right': return pick(at + 1);
    case 'home': return pick(0);
    case 'end': return pick(order.length - 1);
    case 'up': return byRows(-1, 1);
    case 'down': return byRows(1, 1);
    case 'pageUp': return byRows(-1, Math.max(1, ground.pageRows));
    case 'pageDown': return byRows(1, Math.max(1, ground.pageRows));
    case 'previousSection': return start(ground.sectionStarts, -1);
    case 'nextSection': return start(ground.sectionStarts, 1);
    case 'previousChapter': return start(ground.chapterStarts, -1);
    default: return start(ground.chapterStarts, 1);
  }
}
