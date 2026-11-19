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
