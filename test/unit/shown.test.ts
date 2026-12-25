import { describe, expect, it } from 'vitest';
import { buildDeckModel, buildModel, type RawDocument } from '../../src/core/model.js';
import { samePage, shownPage } from '../../src/viewer/shown.js';

const raw = (labels: string[]): RawDocument => ({
  numPages: labels.length,
  labels,
  title: 'Notes',
  outline: [{ title: 'One', page: 0, children: [{ title: 'First', page: 1, children: [] }, { title: 'Second', page: 3, children: [] }] }],
});

const more = { readTitle: null, name: 'notes.pdf', mode: 'large' as const };

describe('the page shown', () => {
  const model = buildModel(raw(['1', '2', '2', '3']), { leafBookmarks: 'title' });

  it('names the page, its PDF and the headings above it', () => {
    expect(shownPage(model, { frame: 1, step: 1 }, more)).toEqual({
      frameIndex: 1, step: 1, pageIndex: 2, pageLabel: '2', number: '2', title: 'First', readTitle: null,
      source: { index: 0, name: 'notes.pdf', title: 'Notes', page: 2 }, headings: ['One'], mode: 'large',
    });
  });

  it('counts the page within its own PDF among several', () => {
    const joined = buildDeckModel([{ raw: raw(['1', '2']), key: 'a' }, { raw: raw(['1', '2']), key: 'b' }]);
    const shown = shownPage(joined, { frame: 3, step: 0 }, more)!;
    expect(shown.pageIndex).toBe(3);
    expect(shown.source).toMatchObject({ index: 1, page: 1 });
  });

  it('is null for a place the model does not have', () => {
    expect(shownPage(model, { frame: 9, step: 0 }, more)).toBeNull();
  });

  it('is the same only while nothing of it changed', () => {
    const shown = shownPage(model, { frame: 1, step: 0 }, more)!;
    expect(samePage(shown, { ...shown, headings: ['One'], source: { ...shown.source } }, false)).toBe(true);
    for (const change of [{ step: 1 }, { readTitle: 'Read' }, { headings: ['Two'] }, { mode: 'presentation' as const }, { frameIndex: 2 }]) {
      expect(samePage(shown, { ...shown, ...change }, false)).toBe(false);
    }
    expect(samePage(shown, null, false)).toBe(false);
    expect(samePage(null, null, false)).toBe(true);
  });

  it('keeps being the same where only its position moved in a rebuilt model', () => {
    const shown = shownPage(model, { frame: 1, step: 0 }, more)!;
    const moved = { ...shown, frameIndex: 2, pageIndex: 3, source: { ...shown.source, page: 3 } };
    expect(samePage(shown, moved, true)).toBe(true);
    expect(samePage(shown, { ...moved, pageLabel: '3' }, true)).toBe(false);
  });
});
