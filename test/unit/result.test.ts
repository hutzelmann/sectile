import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildModel } from '../../src/core/model.js';
import { flagsOf, readResult, type DifftychPair, type DifftychResult } from '../../src/watch/logic/result.js';
import { summarizeChanges } from '../../src/watch/logic/status.js';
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
  ({ before, after, status, moved: false, ...more });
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
