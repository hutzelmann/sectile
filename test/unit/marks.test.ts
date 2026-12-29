import { describe, expect, it } from 'vitest';
import { buildModel, type RawDocument } from '../../src/core/model.js';
import {
  countByKind, describeCounts, kindsAmong, marksByHeading, marksInRange, marksOnStep, placeMarks, shownMarks,
  type Mark, type MarkKind,
} from '../../src/marks/logic.js';

// Seven pages: 0:01, 1:01 (three steps), 1:02, 2:01, 2:02, and 1:01 once more far behind.
const raw: RawDocument = {
  numPages: 8,
  labels: ['0:01', '1:01', '1:01', '1:01', '1:02', '2:01', '2:02', '1:01'],
  outline: [
    { title: 'One', page: 1, children: [{ title: 'One.A', page: 4, children: [] }] },
    { title: 'Two', page: 5, children: [] },
  ],
  title: null,
};
const model = buildModel(raw, { leafBookmarks: 'heading' });
const legend: MarkKind[] = [
  { kind: 'open', name: 'open', tone: 'warning' },
  { kind: 'work', name: 'in work', tone: 'info' },
  { kind: 'later', name: 'later', tone: 'neutral', hidden: true },
];
const mark = (id: string, label: string, kind: string, step?: number): Mark => ({ id, label, kind, text: `text ${id}`, ...(step === undefined ? {} : { step }) });

describe('placing marks', () => {
  it('puts several marks on one slide, slide marks before step marks', () => {
    const placed = placeMarks(model.frames, [
      mark('a', '1:01', 'later', 2), mark('b', '1:01', 'later'), mark('c', '1:01', 'open'), mark('d', '1:01', 'work', 0),
    ], legend);
    expect(placed.byFrame.get(1)!.map((m) => m.id)).toEqual(['b', 'c', 'd', 'a']);
    expect(placed.unplaced).toEqual([]);
    expect(placed.counts.get('later')).toBe(2);
  });

  it('leaves out unknown labels and steps the slide does not have (scenarios: Unknown label, Step out of range)', () => {
    const placed = placeMarks(model.frames, [
      mark('a', '9:99', 'open'), mark('b', '1:02', 'open', 1), mark('c', '1:01', 'open', 3), mark('d', '1:01', 'open', 1.5),
      mark('e', '1:01', 'open', -1), mark('f', '1:01', 'open', 2),
    ], legend);
    expect(placed.unplaced.map((m) => m.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(placed.byFrame.get(1)!.map((m) => m.id)).toEqual(['f']);
  });

  it('ignores what is no mark', () => {
    const placed = placeMarks(model.frames, [null, 3, { label: '1:02' }, mark('a', '1:02', 'open')] as unknown as Mark[], legend);
    expect([...placed.byFrame.values()].flat().map((m) => m.id)).toEqual(['a']);
  });

  it('names a label shared by two frames by the first', () => {
    expect(model.frames.filter((f) => f.label === '1:01')).toHaveLength(2);
    const placed = placeMarks(model.frames, [mark('a', '1:01', 'open')], legend);
    expect([...placed.byFrame.keys()]).toEqual([1]);
  });

  it('works on a deck without page labels', () => {
    const plain = buildModel({ numPages: 3, labels: null, outline: [], title: null });
    const placed = placeMarks(plain.frames, [mark('a', '2', 'open')], legend);
    expect([...placed.byFrame.keys()]).toEqual([1]);
  });

  it('gives kinds without legend their own name and the neutral tone (scenario: Kind without legend)', () => {
    const placed = placeMarks(model.frames, [mark('a', '1:02', 'idea'), mark('b', '0:01', 'open'), mark('c', '2:01', 'zz')], legend);
    expect(placed.kinds.map((k) => [k.kind, k.name, k.tone, k.rank])).toEqual([
      ['open', 'open', 'warning', 0], ['work', 'in work', 'info', 1], ['later', 'later', 'neutral', 2],
      ['idea', 'idea', 'neutral', 3], ['zz', 'zz', 'neutral', 4],
    ]);
    expect(placed.kinds[2].hidden).toBe(true);
    const none = placeMarks(model.frames, [mark('a', '1:02', 'idea')], null);
    expect(none.kinds.map((k) => k.name)).toEqual(['idea']);
  });

  it('takes an unknown tone as neutral and a legend entry once', () => {
    const placed = placeMarks(model.frames, [], [
      { kind: 'x', tone: 'pink' as never }, { kind: 'x', tone: 'error' }, { kind: 'y', name: '' },
    ]);
    expect(placed.kinds.map((k) => [k.kind, k.name, k.tone])).toEqual([['x', 'x', 'neutral'], ['y', 'y', 'neutral']]);
  });

  it('takes the style hatch, and anything else or nothing as tag (scenario: Tag by default)', () => {
    const placed = placeMarks(model.frames, [mark('a', '1:02', 'idea')], [
      { kind: 'work', style: 'hatch' }, { kind: 'open', style: 'fancy' as never }, { kind: 'later' }, { kind: 'done', style: 'tag' },
    ]);
    expect(placed.kinds.map((k) => [k.kind, k.style])).toEqual([
      ['work', 'hatch'], ['open', 'tag'], ['later', 'tag'], ['done', 'tag'], ['idea', 'tag'],
    ]);
  });
});

describe('what the reader sees', () => {
  const placed = placeMarks(model.frames, [
    mark('a', '1:01', 'later'), mark('b', '1:01', 'work'), mark('c', '1:01', 'open', 1), mark('d', '2:02', 'later'),
    mark('e', '1:02', 'open'),
  ], legend);

  it('hides hidden kinds and puts the most important first', () => {
    const shown = shownMarks(placed, new Set(['later']));
    expect([...shown.keys()]).toEqual([1, 2]);
    expect(shown.get(1)!.map((m) => m.id)).toEqual(['c', 'b']);
    const all = shownMarks(placed, new Set());
    expect(all.get(1)!.map((m) => m.id)).toEqual(['c', 'b', 'a']);
    expect(kindsAmong(all.get(1)!, placed).map((k) => k.kind)).toEqual(['open', 'work', 'later']);
  });

  it('keeps the marks of one step', () => {
    const marks = placed.byFrame.get(1)!;
    expect(marksOnStep(marks, 0).map((m) => m.id)).toEqual(['a', 'b']);
    expect(marksOnStep(marks, 1).map((m) => m.id)).toEqual(['a', 'b', 'c']);
  });

  it('counts per kind and per heading', () => {
    const shown = shownMarks(placed, new Set());
    const counts = countByKind([...shown.values()].flat(), placed);
    expect(describeCounts(counts)).toBe('2 open, 1 in work, 2 later');
    const below = marksByHeading(model, shown);
    const one = model.headings.find((h) => h.title === 'One')!;
    const oneA = model.headings.find((h) => h.title === 'One.A')!;
    const two = model.headings.find((h) => h.title === 'Two')!;
    expect(below.get(one.id)!.map((m) => m.id).sort()).toEqual(['a', 'b', 'c', 'e']);
    expect(below.get(oneA.id)!.map((m) => m.id)).toEqual(['e']);
    expect(below.get(two.id)!.map((m) => m.id)).toEqual(['d']);
  });
});

describe('marks of a range', () => {
  const placed = placeMarks(model.frames, [
    mark('d', '2:02', 'later'), mark('s', '1:01', 'open', 2), mark('a', '1:01', 'later'), mark('e', '1:02', 'open'),
  ], legend);

  it('lists all kinds in document order, step marks after slide marks (scenario: Range)', () => {
    expect(marksInRange(model.frames, placed, '1:01-2:02').map((m) => m.id)).toEqual(['a', 's', 'e', 'd']);
    expect(marksInRange(model.frames, placed, '2:02, 1:02').map((m) => m.id)).toEqual(['e', 'd']);
    expect(marksInRange(model.frames, placed, '1:01').map((m) => [m.id, m.step])).toEqual([['a', undefined], ['s', 2]]);
    expect(marksInRange(model.frames, placed, '')).toEqual([]);
    expect(marksInRange(model.frames, placed, '0:01')).toEqual([]);
  });

  it('places 200 marks on 1000 slides with a few reads each, and four times as many with four times the reads', () => {
    // Counted, not timed: how often the slides and marks are read does not depend on what else the machine does.
    const reads = (slides: number) => {
      let count = 0;
      const counted = <T extends object>(item: T): T => new Proxy(item, { get: (target, key, receiver) => (count++, Reflect.get(target, key, receiver)) });
      const big = buildModel({
        numPages: slides, labels: Array.from({ length: slides }, (_, i) => `${Math.floor(i / 100)}:${i % 100}`), outline: [], title: null,
      });
      const marks = Array.from({ length: slides / 5 }, (_, i) => mark(String(i), big.frames[(i * 7) % slides].label, i % 3 === 0 ? 'open' : 'later'));
      const shown = shownMarks(placeMarks(big.frames.map(counted), marks.map(counted), legend), new Set(['later']));
      expect(shown.size).toBeGreaterThan(0);
      return count;
    };
    const small = reads(1000);
    expect(small).toBeLessThan(20 * 1200);
    // Linear work reads 4 times as often, work for every mark on every slide 16 times.
    expect(reads(4000) / small).toBeLessThan(5);
  });
});
