import { describe, expect, it } from 'vitest';
import { buildModel, findFrameByLabel, type DocumentModel } from '../../src/core/model.js';
import { SearchIndex, visibleHeadings } from '../../src/core/search.js';
import { computeLayout } from '../../src/core/layout.js';
import { extractFrameText } from '../../src/pdf/text.js';
import { openFixture, rawFixture } from './helpers.js';

const labels = (model: DocumentModel, hits: Set<number> | null) =>
  [...(hits ?? [])].sort((a, b) => a - b).map((i) => model.frames[i].label);

describe('search', async () => {
  const model = buildModel(await rawFixture('deck.pdf'));

  it('returns no filter for an empty query (scenario: Clearing)', () => {
    expect(new SearchIndex(model).query('   ')).toBeNull();
  });

  it('finds frames by title without regard to case', () => {
    const hits = new SearchIndex(model).query('index of chapters');
    expect(labels(model, hits)).toEqual(['2']);
  });

  it('tolerates a typo (scenario: Typo)', () => {
    const index = new SearchIndex(model);
    const exact = index.query('signatures')!;
    expect(exact.size).toBeGreaterThan(0);
    expect(index.query('signatrues')).toEqual(exact);
  });

  it('matches word beginnings (scenario: Word beginning)', () => {
    const index = new SearchIndex(model);
    expect(index.query('carto')!.size).toBe(13); // the whole chapter "3. Cartography"
  });

  it('keeps the whole section when a heading matches (scenario: Query hits a section title)', () => {
    const index = new SearchIndex(model);
    const hits = index.query('tidal modelling')!;
    const chapter = model.roots.find((h) => h.title === '2. Tidal Modelling')!;
    const inChapter = model.frames.filter((f) => f.heading === chapter || f.heading?.parent === chapter);
    expect(hits.size).toBe(inChapter.length);
    for (const frame of inChapter) expect(hits.has(frame.index)).toBe(true);
  });

  it('needs every word of the query', () => {
    const index = new SearchIndex(model);
    expect(index.query('cartography zzzzqqq')!.size).toBe(0);
  });

  it('finds slide text once it is set, merged over steps (scenarios: Text arrives later, Word on a later overlay step)', async () => {
    const index = new SearchIndex(model);
    expect(index.query('keelboat')!.size).toBe(0);
    expect(index.progress).toBe(0);
    const doc = await openFixture('deck.pdf');
    try {
      for (const frame of model.frames) index.setFrameText(frame.index, await extractFrameText(doc, frame.pages));
    } finally {
      await doc.loadingTask.destroy();
    }
    expect(index.progress).toBe(1);
    const hits = index.query('keelbaot')!;
    expect(hits.size).toBe(1);
    const frame = model.frames[[...hits][0]];
    expect(frame.pages).toHaveLength(3);
    expect(findFrameByLabel(model, frame.label)).toBe(frame);
    expect(index.query('elmwood keels')!.size).toBe(1);
  });

  it('takes a page label exactly (scenario: Searching for a page)', () => {
    const index = new SearchIndex(model);
    // The fixture labels run 0:01 … 0:13, 1:01 … 3:13.
    expect(labels(model, index.query('1:09'))).toEqual(['1:09']);
    expect(labels(model, index.query('0:13'))).toEqual(['0:13']);
    // Not fuzzy, not "contains the numbers 1 and 9".
    expect(labels(model, index.query('1:9'))).toEqual([]);
    expect(labels(model, index.query('9:19'))).toEqual([]);
    // On the way to a label: the pages that begin like this, nothing else.
    expect(labels(model, index.query('1:1'))).toEqual(['1:10', '1:11', '1:12', '1:13']);
    expect(labels(model, index.query('2:'))).toHaveLength(13);
  });

  it('combines a page with the rest of the syntax', () => {
    const index = new SearchIndex(model);
    expect(labels(model, index.query('1:09 OR 3:02'))).toEqual(['1:09', '3:02']);
    expect(labels(model, index.query('cartography -3:02')).includes('3:02')).toBe(false);
    expect(index.query('cartography -3:02')!.size).toBe(12);
    expect(labels(model, index.query('3:02 cartography'))).toEqual(['3:02']);
    expect(labels(model, index.query('3:02 organization'))).toEqual([]);
  });

  it('finds a bare number as a page and as a word, without typos', async () => {
    const index = new SearchIndex(model);
    // "2" is the label of the second front page; nothing else carries a lone 2 before slide text is read.
    expect(labels(model, index.query('2'))).toContain('2');
    index.setFrameText(10, 'Released in 2023');
    expect(labels(model, index.query('2023'))).toEqual([model.frames[10].label]);
    expect(labels(model, index.query('2024'))).toEqual([]); // one digit off is another year
    expect(labels(model, index.query('2032'))).toEqual([]);
  });

  it('finds a frame by a title set later, and only while it has it', () => {
    const index = new SearchIndex(model);
    const count = () => index.query('2')?.size;
    const before = count();
    index.setFrameTitle(10, 'Quokka husbandry');
    expect(labels(model, index.query('"quokka husbandry"'))).toEqual([model.frames[10].label]);
    index.setFrameTitle(10, null);
    expect(index.query('quokka')!.size).toBe(0);
    expect(count()).toBe(before);
    expect(index.progress).toBe(0);
  });

  it('hides headings without a matching frame (scenario: Filtering)', () => {
    const index = new SearchIndex(model);
    const hits = index.query('index of chapters')!;
    expect(visibleHeadings(model, hits)!.size).toBe(0);
    const some = index.query('keelboat tickets') ?? new Set<number>();
    expect(some.size).toBe(0);
    const carto = index.query('carto')!;
    const shown = visibleHeadings(model, carto)!;
    const titles = model.headings.filter((h) => shown.has(h.id)).map((h) => h.title);
    expect(titles).toEqual(['3. Cartography', '1. Cartography part 1', '2. Cartography part 2', '3. Cartography part 3']);

    const layout = computeLayout({
      model, rowWidth: 1000, tileWidth: 200, gap: 10, aspect: 0.5625, captionHeight: 20,
      headingHeights: [24, 40, 32, 28], collapsed: new Set(), unfolded: new Set(), expandAll: false,
      matches: carto, shownHeadings: shown,
    });
    const tiles = layout.rows.flatMap((row) => (row.kind === 'tiles' ? row.tiles : []));
    expect(tiles).toHaveLength(13);
    expect(layout.rows.filter((row) => row.kind === 'heading')).toHaveLength(4);
  });

  it('finds a page of a sheet by the title of one of its parts', async () => {
    const sheet = buildModel(await rawFixture('sheet.pdf'));
    const frame = sheet.frames.find((f) => f.label === '2')!;
    expect(frame.parts).toContain('2.1: Problem 4');
    expect(labels(sheet, new SearchIndex(sheet).query('"problem 4"')!)).toContain('2');
  });

  it('shows a heading that points at a matching page in a sheet', async () => {
    const sheet = buildModel(await rawFixture('sheet.pdf'), { leafBookmarks: 'heading' });
    const index = new SearchIndex(sheet);
    const hits = index.query('problem 4')!;
    expect(labels(sheet, hits)).toContain('2');
    const shown = visibleHeadings(sheet, new Set([1]))!;
    const titles = sheet.headings.filter((h) => shown.has(h.id)).map((h) => h.title);
    expect(titles).toEqual(['2. Part 2', '2.1: Problem 4', '2.2: Problem 5', '2.3: Problem 6']);
  });
});

describe('searching by tag', async () => {
  const model = buildModel(await rawFixture('tags.pdf'));
  const index = new SearchIndex(model);
  const labels = (query: string) => [...(index.query(query) ?? [])].sort((a, b) => a - b).map((i) => model.frames[i].label);
  const tagged = (key: string) => model.frames.filter((frame) => frame.tags.includes(key)).map((frame) => frame.label);
  const all = model.frames.map((frame) => frame.label);

  it('combines tag terms with the syntax (requirement: Tag terms in the syntax)', () => {
    expect(labels('#exam grading')).toEqual(['1:13']);
    expect(labels('#exam | #homework')).toEqual(['1:03', '1:05', '1:13', '2:04', '2:09']);
    expect(labels('-#grapnel')).toEqual(all.filter((label) => !['2:06', '3:02', '3:03'].includes(label)));
    expect(labels('#task -#homework')).toEqual(['1:03', '1:13', '2:04']);
  });

  it('matches tags, never text (scenario: Tag, not text)', () => {
    expect(labels('#exam')).toEqual(tagged('exam'));
    expect(labels('#exam')).not.toContain('2:07');
    expect(labels('exam')).toContain('2:07');
  });

  it('never matches tags with a plain word (scenario: Word, not tag)', () => {
    expect(labels('homework')).toEqual([]);
  });

  it('matches a complete key exactly, in any case (scenarios: Complete key, Upper case)', () => {
    expect(labels('#exam')).not.toContain('2:06');
    expect(labels('#exam')).not.toContain('0:06');
    expect(labels('#Exam')).toEqual(labels('#exam'));
    expect(labels('#exan')).toEqual([]); // no typo tolerance
  });

  it('matches the beginning of a key typed in part (scenarios: On the way to a key, Unknown key)', () => {
    expect(labels('#ex')).toEqual([...new Set([...tagged('exam'), ...tagged('example')])].sort(byLabel(model)));
    expect(labels('#exma')).toEqual([]);
    expect(labels('-#gr')).toEqual(labels('-#grapnel'));
  });

  it('searches #word as a word in a deck without tags (scenario: Deck without tags)', async () => {
    const plain = new SearchIndex(buildModel(await rawFixture('deck.pdf')));
    expect(plain.hasTags).toBe(false);
    expect([...plain.query('#grading')!]).toEqual([...plain.query('grading')!]);
    expect(plain.query('#grading')!.size).toBeGreaterThan(0);
    expect(plain.tagCounts('grading').size).toBe(0);
  });

  it('counts what a chip would give (requirement: Live counts on chips)', () => {
    const counts = (query: string) => Object.fromEntries(index.tagCounts(query));
    // Empty query: the frames that carry each tag.
    expect(counts('')).toEqual({ task: 5, exam: 3, homework: 2, example: 3, grapnel: 3 });
    // Under #exam: its own chip counts as without its term; the others as added to it.
    expect(counts('#exam')).toEqual({ task: 3, exam: 3, homework: 0, example: 1, grapnel: 0 });
    // Under a word: the frames with the word that carry the tag.
    expect(counts('grading')).toEqual({ task: 1, exam: 1, homework: 0, example: 1, grapnel: 0 });
    // A tag left out counts as if it were required instead.
    expect(counts('-#grapnel').grapnel).toBe(3);
    expect(counts('-#grapnel').example).toBe(2);
    // A tag required as one of several counts the matches that carry it.
    expect(counts('#exam | #homework')).toMatchObject({ exam: 3, homework: 2, task: 5, example: 1 });
  });
});

const byLabel = (model: DocumentModel) => (a: string, b: string) =>
  findFrameByLabel(model, a)!.index - findFrameByLabel(model, b)!.index;
