import { beforeAll, describe, expect, it } from 'vitest';
import { buildModel, findFrame, type DocumentModel } from '../../src/core/model.js';
import { rawFixture } from './helpers.js';

const read = async (name: string) => buildModel(await rawFixture(name));
const shape = (model: DocumentModel) => ({
  frames: model.frames.length,
  labels: model.frames.map((frame) => frame.label).join(' '),
  leafBookmarks: model.leafBookmarks,
  ranks: model.headings.map((heading) => heading.rank).join(' '),
  titles: model.frames.slice(0, 3).map((frame) => frame.title),
});
const NUMBERS = '1 2 3 4 5 6 7 8 9 10 11 12';

describe('PDFs that are not lecture decks', () => {
  let models: Record<'pptx' | 'marp' | 'flat' | 'article' | 'revised', DocumentModel>;
  beforeAll(async () => {
    models = {
      pptx: await read('pptx.pdf'), marp: await read('marp.pdf'), flat: await read('marp-flat.pdf'),
      article: await read('article.pdf'), revised: await read('article-v2.pdf'),
    };
  });

  it('one bookmark per page: every page a slide titled by it, no heading', () => {
    expect(shape(models.pptx)).toEqual({ frames: 12, labels: NUMBERS, leafBookmarks: 'title', ranks: '', titles: ['Aims', 'Schedule', 'Title goes here'] });
    expect(shape(models.flat)).toEqual(shape(models.pptx));
  });

  it('bookmarks on two levels: three chapters over titled slides', () => {
    expect(shape(models.marp)).toEqual({ frames: 12, labels: NUMBERS, leafBookmarks: 'title', ranks: '1 1 1', titles: ['Aims', 'Schedule', 'Title goes here'] });
  });

  it('a text document: every bookmark a heading, every page a slide', () => {
    expect(shape(models.article)).toEqual({
      frames: 14, labels: 'i ii iii 1 2 3 4 5 6 7 8 9 10 1', leafBookmarks: 'heading', ranks: '1 1 2 3 1', titles: [null, null, null],
    });
    // Two slides print 1; the later one is told apart by its page (scenario: Numbering that starts again).
    expect(models.article.frames.filter((frame) => frame.label === '1')).toHaveLength(2);
    expect(models.article.frames[13].name).toBe('1 (p. 14)');
    expect(findFrame(models.article, '1')).toBe(models.article.frames[3]);
    expect(findFrame(models.article, '1 (p. 14)')).toBe(models.article.frames[13]);
    expect(shape(models.revised)).toMatchObject({ frames: 15, labels: 'i ii iii 1 2 3 4 5 6 7 8 9 10 11 1' });
  });

  it('names one source, and every slide belongs to it', () => {
    expect(models.article.sources).toEqual([{ key: '', title: 'Fixture Article', numPages: 14, firstPage: 0 }]);
    expect(new Set(models.article.frames.map((frame) => frame.source))).toEqual(new Set([0]));
  });

  it('keeps the labels as names where no label repeats', async () => {
    for (const frame of (await read('deck.pdf')).frames) expect(frame.name).toBe(frame.label);
  });

  it('reads every page as a slide when asked to (scenario: Pages)', () => {
    const raw = { numPages: 5, labels: ['1', '2', '2', '2', '3'], outline: [], title: null };
    expect(buildModel(raw).frames).toHaveLength(3);
    const model = buildModel(raw, { structure: 'pages' });
    expect(model.frames.map((frame) => frame.pages)).toEqual([[0], [1], [2], [3], [4]]);
    expect(model.frames.map((frame) => frame.name)).toEqual(['1', '2', '2 (p. 3)', '2 (p. 4)', '3']);
  });

  it('takes a reader of the host (scenario: A reader of the host)', () => {
    const raw = { numPages: 4, labels: null, outline: [], title: null };
    const model = buildModel(raw, {
      structure: () => ({
        slides: [{ label: 'A', name: 'A', pages: [0, 1] }, { label: 'B', name: 'B', pages: [2, 3] }],
        outline: [], leaves: 'title', isPart: () => false,
      }),
    });
    expect(model.frames.map((frame) => frame.pages.length)).toEqual([2, 2]);
    expect(model.frameOfPage).toEqual([0, 0, 1, 1]);
  });
});
