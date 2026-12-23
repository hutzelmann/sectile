import { describe, expect, it } from 'vitest';
import {
  buildModel, countOutline, findFrameByLabel, framesUnder, headingPath, outlinePrefix, resolveLeafMode,
  type RawDocument, type RawOutlineItem,
} from '../../src/core/model.js';
import { rawFixture } from './helpers.js';

const leaf = (title: string, page: number): RawOutlineItem => ({ title, page, children: [] });
const raw = (labels: string[] | null, outline: RawOutlineItem[] = [], numPages = labels?.length ?? 0): RawDocument => ({
  numPages, labels, outline, title: null,
});

describe('frames from page labels', () => {
  it('groups overlay pages (scenario: Overlay pages)', () => {
    const model = buildModel(raw(['1', '2', '2', '2', '3']));
    expect(model.frames.map((f) => f.label)).toEqual(['1', '2', '3']);
    expect(model.frames[1].pages).toEqual([1, 2, 3]);
    expect(model.frameOfPage).toEqual([0, 1, 1, 1, 2]);
  });

  it('falls back to page numbers (scenario: No page labels)', () => {
    const model = buildModel(raw(null, [], 5));
    expect(model.frames.map((f) => f.label)).toEqual(['1', '2', '3', '4', '5']);
    expect(model.frames.every((f) => f.pages.length === 1)).toBe(true);
  });

  it('does not merge equal labels that are not adjacent', () => {
    const model = buildModel(raw(['1', '2', '1']));
    expect(model.frames).toHaveLength(3);
    expect(findFrameByLabel(model, '1')!.index).toBe(0);
  });

  it('names a slide by its label (scenario: Labelled deck)', () => {
    const model = buildModel(raw(['1', '2', '3', '4', '0:01']));
    expect(model.frames[4].label).toBe('0:01');
  });
});

describe('heading tree', () => {
  const outline: RawOutlineItem[] = [{
    title: '1. Intro', page: 2,
    children: [{ title: '1.1 Scope', page: 2, children: [leaf('A', 2), leaf('B', 3)] }],
  }];

  it('maps depth to level and lists frames under the preceding bookmark (scenario: Nested outline)', () => {
    const model = buildModel(raw(['a', 'b', 'c', 'd', 'e'], outline), { leafBookmarks: 'title' });
    const [intro, scope] = model.headings;
    expect([intro.level, scope.level]).toEqual([1, 2]);
    expect(scope.parent).toBe(intro);
    expect(scope.frames.map((f) => f.label)).toEqual(['c', 'd', 'e']);
    expect(headingPath(model.frames[4].heading).map((h) => h.title)).toEqual(['1. Intro', '1.1 Scope']);
  });

  it('keeps pages before the first bookmark in a leading group (scenario: Pages before the first bookmark)', () => {
    const model = buildModel(raw(['a', 'b', 'c', 'd', 'e'], outline), { leafBookmarks: 'title' });
    expect(model.frames[0].heading).toBeNull();
    expect(model.frames[1].heading).toBeNull();
    expect(model.flow.slice(0, 4).map((i) => i.kind)).toEqual(['frame', 'frame', 'heading', 'heading']);
  });

  it('yields one group without headings (scenario: No outline)', () => {
    const model = buildModel(raw(['a', 'b']));
    expect(model.headings).toHaveLength(0);
    expect(model.flow.map((i) => i.kind)).toEqual(['frame', 'frame']);
  });

  it('lists a frame under the parent of its leaf bookmark, not under an earlier subsection', () => {
    const tree: RawOutlineItem[] = [{
      title: 'Chapter', page: 0,
      children: [
        { title: 'Sub', page: 0, children: [leaf('A', 0)] },
        leaf('B', 1),
      ],
    }];
    const model = buildModel(raw(['a', 'b'], tree), { leafBookmarks: 'title' });
    expect(model.frames[0].heading!.title).toBe('Sub');
    expect(model.frames[1].heading!.title).toBe('Chapter');
    expect(framesUnder(model.headings[0]).map((f) => f.label)).toEqual(['a', 'b']);
  });

  it('gives no slide the title of a bookmark that points nowhere', () => {
    const tree: RawOutlineItem[] = [
      { title: 'Web link', page: null, children: [] },
      { title: 'Chapter', page: 0, children: [leaf('A', 0), { title: 'Broken', page: 99, children: [] }, leaf('B', 1)] },
    ];
    const model = buildModel(raw(['a', 'b'], tree), { leafBookmarks: 'title' });
    expect(model.frames.map((f) => f.title)).toEqual(['A', 'B']);
    expect(model.frames.every((f) => f.heading?.title === 'Chapter')).toBe(true);
  });

  it('survives an outline that points backwards or nowhere', () => {
    const tree: RawOutlineItem[] = [leaf('Late', 3), leaf('Early', 0), { title: 'Lost', page: null, children: [] }];
    const model = buildModel(raw(['a', 'b', 'c', 'd'], tree), { leafBookmarks: 'heading' });
    expect(model.headings.map((h) => h.frameIndex)).toEqual([3, 3, 3]);
    expect(model.flow.filter((i) => i.kind === 'frame')).toHaveLength(4);
  });
});

describe('leaf bookmarks', () => {
  const slides = (frames: number, leaves: number): RawDocument => {
    const labels = Array.from({ length: frames }, (_, i) => String(i + 1));
    const children = Array.from({ length: leaves }, (_, i) => leaf(`Frame ${i + 1}`, Math.min(i, frames - 1)));
    return raw(labels, [{ title: 'Chapter', page: 0, children }]);
  };

  it('auto: leaves are frame titles in a slide deck (scenario: Slide deck)', () => {
    const model = buildModel(slides(20, 19));
    expect(model.leafBookmarks).toBe('title');
    expect(model.headings.map((h) => h.title)).toEqual(['Chapter']);
    expect(model.frames[3].title).toBe('Frame 4');
  });

  it('auto: leaves that share pages are parts of them in a sheet (scenario: Exercise sheet)', () => {
    const model = buildModel(slides(4, 12));
    expect(model.leafBookmarks).toBe('part');
    // No heading stands over nothing: only the chapter is one, and it holds all pages.
    expect(model.headings.map((h) => h.title)).toEqual(['Chapter']);
    expect(model.headings[0].frames).toHaveLength(4);
    expect(model.frames[0].parts).toEqual(['Frame 1']);
    expect(model.frames[3].parts).toEqual(Array.from({ length: 9 }, (_, i) => `Frame ${i + 4}`));
    expect(model.frames[3].title).toBe(model.frames[3].parts.join(' · '));
  });

  it('title: a second bookmark on a slide is kept as a part, the first names it', () => {
    const model = buildModel(raw(['a', 'b'], [{ title: 'C', page: 0, children: [leaf('One', 0), leaf('Two', 0), leaf('Three', 1)] }]), { leafBookmarks: 'title' });
    expect(model.frames[0].title).toBe('One');
    expect(model.frames[0].parts).toEqual(['One', 'Two']);
  });

  it('auto: few leaves over many pages are headings (scenario: Long sections)', () => {
    expect(buildModel(slides(40, 6)).leafBookmarks).toBe('heading');
  });

  it('follows an explicit setting (scenario: Explicit setting)', () => {
    const model = buildModel(slides(20, 19), { leafBookmarks: 'heading' });
    expect(model.headings).toHaveLength(20);
  });
});

describe('partly read outline', () => {
  const outline: RawOutlineItem[] = [
    { title: 'A', page: 0, children: [leaf('a1', 0), leaf('a2', 1)] },
    { title: 'B', page: 2, children: [{ title: 'B1', page: 2, children: [leaf('b1', 2)] }, leaf('b2', 3)] },
  ];
  const doc = raw(['1', '2', '3', '4'], outline);

  it('takes entries in document order and keeps branches as branches', () => {
    expect(countOutline(outline)).toBe(7);
    const prefix = outlinePrefix(outline, 4);
    expect(prefix.map((i) => i.title)).toEqual(['A', 'B']);
    expect(prefix[0].children.map((i) => i.title)).toEqual(['a1', 'a2']);
    expect(prefix[1].children).toEqual([]);
    expect(prefix[1].branch).toBe(true);
    expect(countOutline(outlinePrefix(outline, 7))).toBe(7);
    expect(outlinePrefix(outline, 0)).toEqual([]);
  });

  it('shows a branch without its children as a heading, not as a frame title', () => {
    const mode = resolveLeafMode(doc, 4, 'auto');
    expect(mode).toBe('title');
    const partial = buildModel({ ...doc, outline: outlinePrefix(outline, 4) }, { leafBookmarks: mode });
    expect(partial.headings.map((h) => h.title)).toEqual(['A', 'B']);
    expect(partial.frames.map((f) => f.title)).toEqual(['a1', 'a2', null, null]);
    expect(partial.frames[3].heading!.title).toBe('B');
    // Heading ids are stable while the outline grows.
    const full = buildModel(doc, { leafBookmarks: mode });
    expect(full.headings.slice(0, 2).map((h) => h.id)).toEqual(partial.headings.map((h) => h.id));
    expect(full.frames.map((f) => f.title)).toEqual(['a1', 'a2', 'b1', 'b2']);
  });
});

describe('fixtures read through PDF.js (scenario: Headless use)', () => {
  it('deck.pdf', async () => {
    const data = await rawFixture('deck.pdf');
    expect(data.title).toBe('Fixture Deck');
    expect(data.numPages).toBe(90);
    const model = buildModel(data);
    expect(model.frames).toHaveLength(54);
    expect(model.leafBookmarks).toBe('title');
    expect(model.roots.map((h) => h.title)).toEqual(
      ['0. Organization', '1. Introduction', '2. Tidal Modelling', '3. Cartography']);
    expect(model.frames[1].title).toBe('Index of Chapters');
    expect(model.frames[1].heading).toBeNull();
    expect(Math.max(...model.headings.map((h) => h.level))).toBe(3);
    const stepped = findFrameByLabel(model, '0:03')!;
    expect(stepped.pages).toHaveLength(3);
    expect(headingPath(stepped.heading).map((h) => h.title)).toEqual(['0. Organization', '1. Organization part 1']);
  });

  it('sheet.pdf', async () => {
    const model = buildModel(await rawFixture('sheet.pdf'));
    expect(model.frames).toHaveLength(4);
    expect(model.leafBookmarks).toBe('part');
    // The problems share pages: they are parts of them, and only the sheets are headings.
    expect(model.headings.every((h) => h.level === 1)).toBe(true);
    expect(model.headings.length + model.frames.reduce((n, f) => n + f.parts.length, 0)).toBe(16);
    expect(model.headings.every((h) => h.frames.length > 0)).toBe(true);
    // As headings, as before, on request.
    expect(buildModel(await rawFixture('sheet.pdf'), { leafBookmarks: 'heading' }).headings).toHaveLength(16);
  });

  it('plain.pdf', async () => {
    const data = await rawFixture('plain.pdf');
    expect(data.labels).toBeNull();
    expect(data.title).toBeNull();
    const model = buildModel(data);
    expect(model.frames.map((f) => f.label)).toEqual(['1', '2', '3', '4', '5']);
    expect(model.headings).toHaveLength(0);
  });

  it('small.pdf', async () => {
    const model = buildModel(await rawFixture('small.pdf'), { leafBookmarks: 'title' });
    expect(model.frames.map((f) => f.label)).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(model.frames[2].title).toBe('Frame c');
    expect(model.frames[0].heading).toBeNull();
  });
});

describe('a talk with one bookmark per page and no page labels', () => {
  it('has a slide per page, named by its number, and no headings', async () => {
    const model = buildModel(await rawFixture('talk_part1.pdf'));
    expect(model.frames.map((f) => f.label)).toEqual(Array.from({ length: 12 }, (_, i) => String(i + 1)));
    expect(model.headings).toEqual([]);
  });
});

describe('blank bookmarks', () => {
  const item = (title: string, page: number, children: RawOutlineItem[] = []): RawOutlineItem => ({ title, page, children });
  const built = (outline: RawOutlineItem[], leafBookmarks: 'title' | 'heading') =>
    buildModel({ numPages: 6, labels: null, title: null, outline }, { leafBookmarks });

  it('keeps what lies below one, a level up', () => {
    const outline = [item('One', 0, [item(' ', 1, [item('Two', 2, [item('A', 2)]), item('B', 3)])]), item('', 4, [item('Three', 4, [item('C', 5)])])];
    const model = built(outline, 'title');
    expect(model.headings.map((heading) => [heading.title, heading.level, heading.parent?.title ?? null]))
      .toEqual([['One', 1, null], ['Two', 2, 'One'], ['Three', 1, null]]);
    expect(model.frames.map((frame) => frame.title)).toEqual([null, null, 'A', 'B', null, 'C']);
    // The blank bookmark's own slide lies where the bookmark stood.
    expect(model.frames.map((frame) => frame.heading?.title ?? null)).toEqual(['One', 'One', 'Two', 'One', 'Three', 'Three']);
  });

  it('makes no heading of a blank one, also where leaves are headings', () => {
    const model = built([item('', 0, [item('One', 0), item('Two', 3)])], 'heading');
    expect(model.headings.map((heading) => [heading.title, heading.level])).toEqual([['One', 1], ['Two', 1]]);
    expect(model.roots).toHaveLength(2);
  });
});
