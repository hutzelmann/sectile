import { describe, expect, it } from 'vitest';
import { DEFAULT_KEPT_BYTES, keysToDrop, type KeptKey } from '../../src/core/keep.js';

const MB = 1024 * 1024;
const keys = (...sizes: number[]): KeptKey[] => sizes.map((size, i) => ({ key: 'ABCDEF'[i], used: (i + 1) * 1000, bytes: size * MB }));

describe('the bound on what is kept', () => {
  it('drops the key used longest ago first', () => {
    expect(keysToDrop(keys(200, 200, 200), 500 * MB)).toEqual(['A']);
    expect(keysToDrop(keys(200, 200, 200), 150 * MB)).toEqual(['A', 'B', 'C']);
  });

  it('never drops a key in use, but the next oldest', () => {
    expect(keysToDrop(keys(200, 200, 200), 500 * MB, new Set(['A']))).toEqual(['B']);
    // Only keys in use left: what is over the bound stays.
    expect(keysToDrop(keys(200, 200), 100 * MB, new Set(['A', 'B']))).toEqual([]);
  });

  it('drops nothing within the bound, and orders by use, not by size or name', () => {
    expect(keysToDrop(keys(100, 100), 500 * MB)).toEqual([]);
    expect(keysToDrop(keys(200, 200, 200), 600 * MB)).toEqual([]);
    const mixed: KeptKey[] = [{ key: 'z', used: 1, bytes: 10 }, { key: 'a', used: 5, bytes: 300 }, { key: 'm', used: 3, bytes: 50 }];
    expect(keysToDrop(mixed, 300)).toEqual(['z', 'm']);
    expect(DEFAULT_KEPT_BYTES).toBe(500 * MB);
  });
});
