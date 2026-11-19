import { describe, expect, it } from 'vitest';
import { clickSelection, formatRanges, parseRanges } from '../../src/core/selection.js';
import { formatHash, hashToLabel, parseHash } from '../../src/core/fileparam.js';

const labels = ['1', '2', '0:01', '0:02', '0:03', '0:04', '1:01', '1:02', 'A-1', 'A-2'];
const set = (...indices: number[]) => new Set(indices);
const sorted = (s: Set<number>) => [...s].sort((a, b) => a - b);

describe('selection as text', () => {
  it('writes runs of three or more as ranges (scenario: Range in the address)', () => {
    expect(formatRanges(labels, set(3, 4, 5, 7))).toBe('0:02-0:04, 1:02');
    expect(formatRanges(labels, set(7, 5, 3, 4))).toBe('0:02-0:04, 1:02');
    expect(formatRanges(labels, set(0, 1))).toBe('1, 2'); // two neighbours: two labels
    expect(formatRanges(labels, set(2))).toBe('0:01');
    expect(formatRanges(labels, set())).toBe('');
    expect(formatRanges(labels, set(3, 4, 5), ',')).toBe('0:02-0:04');
  });

  it('reads the text back', () => {
    expect(sorted(parseRanges('0:02-0:04, 1:02', labels))).toEqual([3, 4, 5, 7]);
    expect(sorted(parseRanges(' 1 ,2', labels))).toEqual([0, 1]);
    expect(sorted(parseRanges('0:04-0:02', labels))).toEqual([3, 4, 5]); // backwards works too
    expect(sorted(parseRanges('', labels))).toEqual([]);
  });

  it('skips what it does not know and copes with hyphens in labels', () => {
    expect(sorted(parseRanges('9:99, 0:01, x-y, 0:02-9:99', labels))).toEqual([2]);
    expect(sorted(parseRanges('A-1', labels))).toEqual([8]);
    expect(sorted(parseRanges('A-1-A-2', labels))).toEqual([8, 9]);
    expect(sorted(parseRanges('1:02-A-1', labels))).toEqual([7, 8]);
  });

  it('round-trips any selection', () => {
    for (const pick of [set(0), set(0, 1, 2, 3), set(1, 3, 5, 7, 9), set(0, 1, 2, 4, 5, 6, 8, 9), set(...labels.keys())]) {
      expect(sorted(parseRanges(formatRanges(labels, pick), labels))).toEqual(sorted(pick));
    }
  });
});

describe('selecting by click', () => {
  const order = [0, 1, 2, 3, 4, 5, 6];
  const plain = { toggle: false, extend: false };
  const ctrl = { toggle: true, extend: false };
  const shift = { toggle: false, extend: true };

  it('selects one slide on a plain click (scenario: Plain click)', () => {
    expect(clickSelection(set(1, 2), 1, 4, plain, order)).toEqual({ selected: set(4), anchor: 4 });
  });

  it('adds and removes with Ctrl (scenario: Ctrl click)', () => {
    const added = clickSelection(set(1), 1, 4, ctrl, order);
    expect(sorted(added.selected)).toEqual([1, 4]);
    expect(added.anchor).toBe(4);
    expect(sorted(clickSelection(added.selected, 4, 1, ctrl, order).selected)).toEqual([4]);
  });

  it('extends from the anchor with Shift, in either direction (scenario: Shift click)', () => {
    expect(sorted(clickSelection(set(2), 2, 5, shift, order).selected)).toEqual([2, 3, 4, 5]);
    expect(sorted(clickSelection(set(2, 3, 4, 5), 2, 0, shift, order).selected)).toEqual([0, 1, 2]);
    expect(clickSelection(set(2), 2, 5, shift, order).anchor).toBe(2); // the anchor stays
  });

  it('adds a range with Ctrl+Shift and skips slides that are not shown', () => {
    const both = { toggle: true, extend: true };
    expect(sorted(clickSelection(set(0), 3, 5, both, order).selected)).toEqual([0, 3, 4, 5]);
    // Under a filter only slides 0, 2, 5, 6 are shown.
    expect(sorted(clickSelection(set(0), 0, 5, shift, [0, 2, 5, 6]).selected)).toEqual([0, 2, 5]);
  });

  it('treats Shift without an anchor as a plain click', () => {
    expect(clickSelection(set(), null, 3, shift, order)).toEqual({ selected: set(3), anchor: 3 });
  });
});

describe('address of the page', () => {
  it('carries slide and selection together', () => {
    expect(formatHash({ slide: '2:14', selection: '0:02-0:04,1:02' })).toBe('#p=2:14&sel=0:02-0:04,1:02');
    expect(formatHash({ slide: null, selection: '0:02-0:04' })).toBe('#sel=0:02-0:04');
    expect(formatHash({ slide: null, selection: null })).toBe('');
    expect(parseHash('#p=2:14&sel=0:02-0:04,1:02')).toEqual({ slide: '2:14', selection: '0:02-0:04,1:02' });
    expect(parseHash('#sel=0:02')).toEqual({ slide: null, selection: '0:02' });
    expect(parseHash('#other&p=&sel=%E0%A4%A')).toEqual({ slide: null, selection: null });
    expect(hashToLabel('#sel=1&p=A%20b')).toBe('A b');
  });

  it('escapes what would break the fragment', () => {
    const state = { slide: 'a&b=c', selection: 'x y, #z' };
    expect(parseHash(formatHash(state))).toEqual(state);
  });
});
