/* Where the slides of one version of a deck are in another. */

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
