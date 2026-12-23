import { describe, expect, it } from 'vitest';
import { readSpotlight } from '../../src/watch/logic/spotlight.js';

const page = (extra: object = {}) => ({ page: 3, mostly: false, extra: false, boxes: [[10, 20, 30, 40]], moved: [], ...extra });

describe('answer of a spotlight program', () => {
  it('reads boxes, moved places and notes of both sides', () => {
    const regions = readSpotlight({
      before: { notes: [], pages: [page({ boxes: [] , moved: [[1, 2, 3, 4]] })] },
      after: { notes: ['(only moved)'], pages: [page()] },
    })!;
    expect(regions.before).toEqual({ boxes: [], moved: [[1, 2, 3, 4]], notes: [], whole: false });
    expect(regions.after).toEqual({ boxes: [[10, 20, 30, 40]], moved: [], notes: ['(only moved)'], whole: false });
  });

  it('takes a page that mostly changed or has no counterpart as whole', () => {
    const regions = readSpotlight({
      before: { notes: [], pages: [page({ mostly: true })] },
      after: { notes: [], pages: [page({ extra: true })] },
    })!;
    expect(regions.before.whole).toBe(true);
    expect(regions.after.whole).toBe(true);
  });

  it('drops boxes that are no boxes and refuses another shape', () => {
    const regions = readSpotlight({
      before: { notes: [3, 'x'], pages: [page({ boxes: [[1, 2, 3], ['a', 2, 3, 4], [1, 2, 3, 4], [1, 2, 3, Infinity]] })] },
      after: { notes: [], pages: [page()] },
    })!;
    expect(regions.before.boxes).toEqual([[1, 2, 3, 4]]);
    expect(regions.before.notes).toEqual(['x']);
    expect(readSpotlight(null)).toBeNull();
    expect(readSpotlight({ before: { notes: [], pages: [] }, after: { notes: [], pages: [page()] } })).toBeNull();
    expect(readSpotlight({ before: { notes: [], pages: [page(), page()] }, after: { notes: [], pages: [page()] } })).toBeNull();
    expect(readSpotlight({ after: { notes: [], pages: [page()] } })).toBeNull();
  });
});
