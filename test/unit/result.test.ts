import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildModel } from '../../src/core/model.js';
import { flagsOf, lightOf, readResult, type DifftychPair, type DifftychResult } from '../../src/watch/logic/result.js';
import { summarizeChanges, type DeckDiff } from '../../src/watch/logic/status.js';
import { rawFixture } from './helpers.js';

const fixtures = fileURLToPath(new URL('../fixtures/', import.meta.url));
const short = (name: string) => createHash('sha256').update(readFileSync(`${fixtures}out/${name}`)).digest('hex').slice(0, 16);
/** What difftych wrote of two fixtures, as recorded. */
const recorded = (before: string, after: string) =>
  readResult(JSON.parse(readFileSync(`${fixtures}difftych/${short(before)}-${short(after)}.json`, 'utf8')))!;

/** A deck of slides with these numbers of pages. */
const slides = (...sizes: number[]) => {
  let next = 0;
  return sizes.map((size) => ({ pages: Array.from({ length: size }, () => next++) }));
};

const pair = (before: number | null, after: number | null, status = 'changed', more: Partial<DifftychPair> = {}): DifftychPair =>
  ({ before, after, status, moved: false, size: { before: [360, 270], after: [360, 270] }, notes: [], regions: { before: [], after: [] },
    light: { before: 'dimmed', after: 'dimmed' }, ...more });
/** Pages `from` on in both, `count` of them, with nothing to say. */
const run = (before: number, after: number, count: number) => ({ before, after, count });
const result = (before: number, after: number, unchanged: DifftychResult['unchanged'], pages: DifftychPair[]): DifftychResult =>
  ({ before: { sha256: 'a', pages: before }, after: { sha256: 'b', pages: after }, unchanged, pages });

const statusOf = (found: DifftychResult, now: ReturnType<typeof slides>, then: ReturnType<typeof slides>) => flagsOf(found, now, then)!.status;

describe('the flags of a difftych result', () => {
  it('of the recorded fixture pair: two changed, one new, one moved, one removed', async () => {
    const [base, shown] = [buildModel(await rawFixture('deck.pdf')), buildModel(await rawFixture('deck-v2.pdf'))];
    const found = recorded('deck.pdf', 'deck-v2.pdf');
    const diff = flagsOf(found, shown.frames, base.frames)!;
    const summary = summarizeChanges(diff, shown.frames, base.frames);
    expect(summary).toMatchObject({ changed: ['0:04', '2:06'], added: ['1:04'], moved: ['3:07'] });
    expect(summary.removed).toEqual([{ label: '3:04', title: 'Anchorage Models 3.1.3', after: '3:03' }]);
    expect(summary.counts).toMatchObject({ changed: 2, added: 1, moved: 1, removed: 1 });
    // Each slide of the later version is matched with the slide it was.
    const at = (label: string) => base.frames[diff.baseOf[shown.frames.findIndex((frame) => frame.label === label)]].label;
    expect([at('0:04'), at('1:05'), at('3:07')]).toEqual(['0:04', '1:04', '3:12']);
  });

  it('flags nothing between two builds that differ only in metadata', async () => {
    const model = buildModel(await rawFixture('deck.pdf'));
    const found = recorded('deck.pdf', 'deck-meta.pdf');
    const diff = flagsOf(found, model.frames, model.frames)!;
    expect(new Set(diff.status)).toEqual(new Set(['same']));
    expect(diff.removed).toEqual([]);
  });

  it('marks a slide changed when a step came', () => {
    const found = result(2, 3, [run(1, 1, 2)], [pair(null, 3, 'added')]);
    expect(statusOf(found, slides(3), slides(2))).toEqual(['changed']);
  });

  it('marks a slide changed when a step went', () => {
    const found = result(3, 2, [run(1, 1, 2)], [pair(3, null, 'removed', { follows: 2 })]);
    const diff = flagsOf(found, slides(2), slides(3))!;
    expect(diff.status).toEqual(['changed']);
    expect(diff.removed).toEqual([]);
  });

  it('matches both halves of a split page with the page they were', () => {
    const found = result(2, 3, [run(1, 1, 1)], [pair(2, 2), pair(2, 3)]);
    const diff = flagsOf(found, slides(1, 1, 1), slides(1, 1))!;
    expect(diff.status).toEqual(['same', 'changed', 'changed']);
    expect(diff.baseOf).toEqual([0, 1, 1]);
  });

  it('takes the run of unchanged pages over a pair that names the same page', () => {
    const found = result(2, 2, [run(1, 1, 1)], [pair(1, 2)]);
    const diff = flagsOf(found, slides(1, 1), slides(1, 1))!;
    expect(diff.baseOf).toEqual([0, 0]);
    expect(diff.status).toEqual(['same', 'changed']);
  });

  it('takes the first pair that names a page', () => {
    const found = result(2, 2, [], [pair(2, 1, 'unchanged', { moved: true }), pair(1, 1), pair(1, 2)]);
    expect(flagsOf(found, slides(1, 1), slides(1, 1))!.baseOf).toEqual([1, 0]);
    expect(statusOf(found, slides(1, 1), slides(1, 1))).toEqual(['moved', 'changed']);
  });

  it('puts a removed slide at the start when it follows none', () => {
    const found = result(2, 1, [run(2, 1, 1)], [pair(1, null, 'removed', { follows: 0 })]);
    expect(flagsOf(found, slides(1), slides(1, 1))!.removed).toEqual([{ base: 0, after: -1 }]);
  });

  it('gives no flag to a page on which content only shifted', () => {
    const found = result(2, 2, [], [pair(1, 1, 'shifted'), pair(2, 2, 'shifted')]);
    expect(statusOf(found, slides(1, 1), slides(1, 1))).toEqual(['same', 'same']);
  });

  it('gives nothing for a result of files with other page counts', () => {
    const found = result(2, 2, [run(1, 1, 2)], []);
    expect(flagsOf(found, slides(1, 1, 1), slides(1, 1))).toBeNull();
    expect(flagsOf(found, slides(1, 1), slides(1))).toBeNull();
  });
});

describe('the light on a changed page', () => {
  it('takes the changed boxes as bright and the shifted ones as half lit, side by side', () => {
    const found = result(1, 1, [], [pair(1, 1, 'changed', {
      regions: { before: [{ box: [1, 2, 3, 4], level: 'shifted' }], after: [{ box: [5, 6, 7, 8], level: 'changed' }] },
      notes: [{ code: 'moved-to-page', text: 'content went to page 2' }, { code: 'renumbered', text: 'page numbers moved on' }],
    })]);
    const { basePage, spot } = lightOf(found, 0);
    expect(basePage).toBe(0);
    expect(spot!.regions.before).toEqual({ boxes: [], moved: [[1, 2, 3, 4]], notes: ['renumbered'], whole: false });
    expect(spot!.regions.after.boxes).toEqual([[5, 6, 7, 8]]);
    expect([spot!.before, spot!.after]).toEqual([[360, 270], [360, 270]]);
  });

  it('dims a page only when the result says it is dimmed', () => {
    const regions = { before: [], after: [{ box: [0, 0, 360, 270] as const, level: 'changed' }] };
    const whole = (light: DifftychPair['light']) => {
      const { before, after } = lightOf(result(1, 1, [], [pair(1, 1, 'changed', { regions, light })]), 0).spot!.regions;
      return [before.whole, after.whole];
    };
    // However large the changed box: the result decides.
    expect(whole({ before: 'dimmed', after: 'dimmed' })).toEqual([false, false]);
    expect(whole({ before: 'other-mostly-lit', after: 'mostly-lit' })).toEqual([true, true]);
    expect(whole({ before: 'no-mark', after: 'no-mark' })).toEqual([true, true]);
    expect(whole({ before: null, after: null })).toEqual([true, true]);
  });

  it('says renumbered once and briefly, and leaves out what is not worth a word', () => {
    const notes = [
      { code: 'renumbered', text: 'page numbers moved on: 3 → 4' },
      { code: 'renumbered', text: 'numbers of a list counted on: 1 → 2, 2 → 3' },
      { code: 'reference-resolved', text: 'a reference was resolved' },
      { code: 'small-shift', text: 'something moved by 1.3 pt left, less than the limit' },
      { code: 'reflowed', text: 'the lines of a text break at other places' },
    ];
    const { spot } = lightOf(result(1, 1, [], [pair(1, 1, 'changed', { notes })]), 0);
    expect(spot!.regions.after.notes).toEqual(['renumbered', 'the lines of a text break at other places']);
  });

  it('tells frames that changed their size once, without measurements, and moved content by its pages', () => {
    const grown = (size: string) => ({ code: 'frame-grown', text: `a frame changed its size with its content: ${size} pt → 9.0 × 9.0 pt` });
    const moved = { code: 'moved-to-page', text: 'content went to page 3', other_pages: { before: [3], after: [1, 2] } };
    const { spot } = lightOf(result(1, 1, [], [pair(1, 1, 'changed', { notes: [moved, grown('1.0 × 2.0'), grown('3.0 × 4.0')] })]), 0);
    expect(spot!.regions.after.notes).toEqual(['a frame changed its size with its content']);
    expect(spot!.moved).toEqual({ to: [2], from: [0, 1] });
  });

  it('flags no page that was only renumbered', () => {
    const found = result(1, 1, [], [pair(1, 1, 'unchanged', { notes: [{ code: 'renumbered', text: 'page numbers moved on: 3 → 4' }] })]);
    expect(statusOf(found, slides(1), slides(1))).toEqual(['same']);
  });

  it('has nothing to say of an added page and of a page that stayed', () => {
    const found = result(1, 2, [run(1, 1, 1)], [pair(null, 2, 'added', { size: { before: null, after: [360, 270] } })]);
    expect(lightOf(found, 0)).toEqual({ basePage: 0, spot: null });
    expect(lightOf(found, 1)).toEqual({ basePage: -1, spot: null });
  });

  it('reads the light of each side, none of a missing one', () => {
    const found = readResult({ format: 'difftych-result', version: 1, before: { sha256: 'a', pages: 1 }, after: { sha256: 'b', pages: 1 },
      unchanged: [], pages: [{ before: null, after: 1, status: 'added', light: { after: 'added' } }] })!;
    expect(found.pages[0].light).toEqual({ before: null, after: 'added' });
  });

  it('lights the new line of the fixture pair', () => {
    const { basePage, spot } = lightOf(recorded('deck.pdf', 'deck-v2.pdf'), 7);
    expect(basePage).toBe(7);
    expect(spot!.regions.after).toMatchObject({ boxes: [[24, 79.38, 222.74, 88.18]], whole: false });
    expect(spot!.regions.before.boxes).toEqual([[23.25, 79, 24.75, 90.4]]);
  });
});

describe('reading a difftych result', () => {
  const good = { format: 'difftych-result', version: 1, before: { sha256: 'a', pages: 1 }, after: { sha256: 'b', pages: 1 }, unchanged: [], pages: [] };

  it('takes format version 1 and ignores what it does not know', () => {
    expect(readResult({ ...good, new: true })).toEqual(result(1, 1, [], []));
  });

  it('takes no other format or version', () => {
    expect(readResult({ ...good, version: 2 })).toBeNull();
    expect(readResult({ ...good, format: 'difftych-pictures' })).toBeNull();
  });

  it('takes nothing that lacks what the flags are made of', () => {
    for (const bad of [null, 'text', { ...good, pages: undefined }, { ...good, after: {} }, { ...good, unchanged: [{ before: 1 }] }, { ...good, pages: [{ before: 'one' }] }]) {
      expect(readResult(bad)).toBeNull();
    }
  });
});

it('summarizes the flags by page label', () => {
  const frames = (...names: string[]) => names.map((name, i) => ({ label: `0:0${i + 1}`, title: `Title ${name}` }));
  const diff: DeckDiff = { status: ['same', 'added', 'same', 'moved'], baseOf: [0, -1, 3, 1], removed: [{ base: 2, after: 0 }] };
  expect(summarizeChanges(diff, frames('a', 'new', 'd', 'b'), frames('a', 'b', 'c', 'd'))).toEqual({
    counts: { same: 2, changed: 0, added: 1, moved: 1, removed: 1 },
    changed: [], added: ['0:02'], moved: ['0:04'],
    removed: [{ label: '0:03', title: 'Title c', after: '0:01' }],
  });
});
