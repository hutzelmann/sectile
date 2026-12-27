/* Where a presentation begun from the overview starts. */

/**
 * Where "Present these" starts: at the one page selected if it is one of them, else where a
 * talk through these pages stopped (`resume`) before their last, else at the first of them.
 */
export function presentFirst(found: readonly number[], selected: ReadonlySet<number>, resume: number | null): number | null {
  const [one] = selected.size === 1 ? [...selected] : [];
  // The page a talk was left on is selected by that: it is the talk's place, not a choice of its own.
  if (one !== undefined && one !== resume && found.includes(one)) return one;
  // A talk that ran to its end begins anew.
  if (resume !== null && found.includes(resume) && resume !== found[found.length - 1]) return resume;
  return found[0] ?? null;
}

/**
 * Where a presentation begun from the overview starts: at the one page selected, else at the
 * first of the pages it steps through that is in view or after it, else at the last of them.
 * `top` is the page at the top of the view.
 */
export function presentStart(found: readonly number[], selected: ReadonlySet<number>, top: number | null): number | null {
  if (selected.size === 1) return [...selected][0];
  if (found.length === 0) return null;
  return found.find((index) => index >= (top ?? 0)) ?? found[found.length - 1];
}
