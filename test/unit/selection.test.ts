import { describe, expect, it } from 'vitest';
import { clickSelection, formatByPdf, formatRanges, moveTarget, parseRanges, type SelectionGround } from '../../src/core/selection.js';
import { formatHash, hashToLabel, parseHash, readFragment, splitFragment, writeFragment } from '../../src/core/fileparam.js';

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

describe('selection as it is copied', () => {
  const frames = (key: string, source: number, own: string[]) => own.map((label) => ({ name: key === '' ? label : `${key}/${label}`, source }));

  it('is the range for one PDF', () => {
    const one = frames('', 0, labels);
    expect(formatByPdf([{ key: '', title: 'Storage' }], one, set(3, 4, 5, 7))).toBe('0:02-0:04, 1:02');
  });

  it('names each PDF of several as the overview does, with its own labels, in their order (scenario: Copying from several PDFs)', () => {
    const pdfs = [{ key: '1', title: 'Storage' }, { key: '2', title: 'Processes' }, { key: 'c.pdf', title: null }];
    const all = [...frames('1', 0, ['1', '2', '3', '4', '5', '6', '7']), ...frames('2', 1, ['1', '2', '3']), ...frames('c.pdf', 2, ['A-1'])];
    expect(formatByPdf(pdfs, all, set(8, 6, 2))).toBe('Storage: 3, 7 · Processes: 2');
    // A run ends with its PDF, and a PDF without a name is said by its key.
    expect(formatByPdf(pdfs, all, set(4, 5, 6, 7, 8, 9, 10))).toBe('Storage: 5-7 · Processes: 1-3 · c.pdf: A-1');
    expect(formatByPdf(pdfs, all, set())).toBe('');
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

describe('address of the page inside a host page', () => {
  it('leaves the fragment to the viewer by default', () => {
    expect(splitFragment('#p=2:14&sel=0:02', 'own')).toEqual({ host: '', own: 'p=2:14&sel=0:02' });
    expect(writeFragment('#p=2:14', { slide: null, selection: '0:02-0:04' }, 'own')).toBe('#sel=0:02-0:04');
    expect(writeFragment('#sel=0:02', { slide: null, selection: null }, 'own')).toBe('');
    expect(readFragment('#p=2:14&sel=0:02', 'own')).toEqual({ slide: '2:14', selection: '0:02' });
  });

  it('keeps the host page\'s part and writes its own after a question mark (scenario: Selection beside the place of a host)', () => {
    expect(splitFragment('#deck/handout.pdf/1:03?sel=0:02', 'query')).toEqual({ host: 'deck/handout.pdf/1:03', own: 'sel=0:02' });
    expect(splitFragment('#deck/handout.pdf', 'query')).toEqual({ host: 'deck/handout.pdf', own: '' });
    expect(writeFragment('#deck/handout.pdf/1:03', { slide: null, selection: '0:02-0:04,1:02' }, 'query'))
      .toBe('#deck/handout.pdf/1:03?sel=0:02-0:04,1:02');
    expect(writeFragment('#deck/handout.pdf?sel=0:02', { slide: '2:14', selection: '0:02' }, 'query')).toBe('#deck/handout.pdf?p=2:14&sel=0:02');
    // Nothing to say: the host's part alone, without a question mark.
    expect(writeFragment('#deck/handout.pdf?sel=0:02', { slide: null, selection: null }, 'query')).toBe('#deck/handout.pdf');
    expect(writeFragment('', { slide: null, selection: '0:02' }, 'query')).toBe('#?sel=0:02');
    expect(writeFragment('', { slide: null, selection: null }, 'query')).toBe('');
  });

  it('reads only its own part (scenario: Address of a host with a selection)', () => {
    expect(readFragment('#deck/handout.pdf/1:03?p=2:14&sel=0:02-0:04', 'query')).toEqual({ slide: '2:14', selection: '0:02-0:04' });
    // The host's part may look like the viewer's: it is not read.
    expect(readFragment('#p=2:14', 'query')).toEqual({ slide: null, selection: null });
    expect(readFragment('#deck/p=9?sel=0:02', 'query')).toEqual({ slide: null, selection: '0:02' });
  });
});

describe('moving the selection by key', () => {
  // Slides 0 and 1 before the first chapter; a chapter with 2, the section 3 to 6 (wrapped
  // after four), a pile in the first column of the next row beside 7 and 8; a second chapter
  // with 9 and, three columns on, 10.
  const ground: SelectionGround = {
    rows: [[0, 1], [2], [3, 4, 5, 6], [null, 7, 8], [9, null, null, 10]],
    sectionStarts: new Set([0, 2, 3, 7, 9]), chapterStarts: new Set([0, 2, 9]), pageRows: 2,
  };
  const to = (from: number, move: Parameters<typeof moveTarget>[1], over: Partial<SelectionGround> = {}) => moveTarget(from, move, { ...ground, ...over });

  it('goes to the first and the last slide of its row, past a pile, and stays at the edge (scenario: Home and End)', () => {
    expect(to(5, 'rowStart')).toBe(3);
    expect(to(5, 'rowEnd')).toBe(6);
    expect(to(8, 'rowStart')).toBe(7);
    expect(to(9, 'rowEnd')).toBe(10);
    expect(to(3, 'rowStart')).toBeNull();
    expect(to(2, 'rowEnd')).toBeNull();
  });

  it('goes left and right in reading order, across rows (scenario: Left and right)', () => {
    expect(to(4, 'left')).toBe(3);
    expect(to(4, 'right')).toBe(5);
    expect(to(6, 'right')).toBe(7);
    expect(to(2, 'left')).toBe(1);
    expect(to(0, 'left')).toBeNull();
    expect(to(10, 'right')).toBeNull();
  });

  it('goes up and down in the column, or to the nearest slide of the row (scenario: Up and down)', () => {
    expect(to(4, 'down')).toBe(7);
    expect(to(3, 'down')).toBe(7); // a pile below: the slide beside it
    expect(to(6, 'down')).toBe(8);
    expect(to(8, 'down')).toBe(10);
    expect(to(7, 'down')).toBe(9);
    expect(to(5, 'up')).toBe(2);
    expect(to(2, 'up')).toBe(0);
    expect(to(1, 'up')).toBeNull();
    expect(to(9, 'down')).toBeNull();
  });

  it('goes to the first and the last slide (scenario: Home and End)', () => {
    expect(to(5, 'home')).toBe(0);
    expect(to(5, 'end')).toBe(10);
    expect(to(0, 'home')).toBeNull();
    expect(to(10, 'end')).toBeNull();
  });

  it('goes a page of rows up and down and stops at the ends (scenario: Page keys)', () => {
    expect(to(1, 'pageDown')).toBe(4);
    expect(to(4, 'pageDown')).toBe(9);
    expect(to(8, 'pageDown')).toBe(10);
    expect(to(9, 'pageUp')).toBe(3);
    expect(to(3, 'pageUp')).toBe(0);
    expect(to(4, 'pageDown', { pageRows: 0 })).toBe(7);
  });

  it('goes to the first slide of the section before and after (scenario: Sections and chapters)', () => {
    expect(to(4, 'nextSection')).toBe(7);
    expect(to(4, 'previousSection')).toBe(3); // from the middle: its own first slide
    expect(to(3, 'previousSection')).toBe(2);
    expect(to(8, 'nextChapter')).toBe(9);
    expect(to(8, 'previousChapter')).toBe(2);
    expect(to(2, 'previousChapter')).toBe(0);
    expect(to(10, 'nextSection')).toBeNull();
    expect(to(0, 'previousSection')).toBeNull();
  });

  it('keeps to the tiles of a slide whose steps stand apart', () => {
    // Slide 4 unfolded into two tiles at the end of a row and the start of the next.
    const rows = [[3, 4], [4, 5], [6, 7]];
    const unfolded = { ...ground, rows };
    expect(moveTarget(4, 'right', unfolded)).toBe(5);
    expect(moveTarget(4, 'down', unfolded)).toBe(6);
    expect(moveTarget(4, 'up', unfolded)).toBeNull();
    expect(moveTarget(5, 'up', unfolded)).toBe(4);
  });

  it('moves nowhere from a slide without a tile', () => {
    expect(to(42, 'right')).toBeNull();
  });
});
