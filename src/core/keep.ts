/**
 * The bound on what the viewer keeps in the browser: which keys go when more is kept than the
 * bound allows. Pure logic; the store in `src/pdf/store.ts` does the work.
 */

/** What is kept under one key: when it was last used, and how many bytes it holds. */
export interface KeptKey {
  key: string;
  /** Milliseconds since the epoch. */
  used: number;
  bytes: number;
}

/** What may be kept unless the host page sets another bound: 500 MB. */
export const DEFAULT_KEPT_BYTES = 500 * 1024 * 1024;

/**
 * Keys whose renderings are dropped so that the rest fits into `bound`: the ones used
 * longest ago first, never one in `inUse`. Empty when all fits. When only keys in use are
 * left, what is over the bound stays.
 */
export function keysToDrop(keys: readonly KeptKey[], bound: number, inUse: ReadonlySet<string> = new Set()): string[] {
  let total = keys.reduce((sum, entry) => sum + Math.max(0, entry.bytes), 0);
  if (total <= bound) return [];
  const dropped: string[] = [];
  for (const entry of [...keys].sort((a, b) => a.used - b.used || (a.key < b.key ? -1 : 1))) {
    if (total <= bound) break;
    if (inUse.has(entry.key)) continue;
    dropped.push(entry.key);
    total -= Math.max(0, entry.bytes);
  }
  return dropped;
}
