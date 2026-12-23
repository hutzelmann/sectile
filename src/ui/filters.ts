/* The slides that the search and every extension let through. */
import type { Filter } from './extension.js';

export interface Through {
  /** Null for all. */
  shown: ReadonlySet<number> | null;
  /** The sentence of the first filter that left nothing. */
  empty: string | null;
}

export function throughFilters(shown: ReadonlySet<number> | null, filters: readonly Filter[]): Through {
  let empty: string | null = null;
  for (const filter of filters) {
    const before: ReadonlySet<number> | null = shown;
    shown = before ? new Set([...filter.frames].filter((index) => before.has(index))) : filter.frames;
    if (shown.size === 0 && before?.size !== 0) empty ??= filter.empty ?? null;
  }
  return { shown, empty };
}
