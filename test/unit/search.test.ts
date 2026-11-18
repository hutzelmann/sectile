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
      headingHeights: [40, 32, 28], collapsed: new Set(), unfolded: new Set(), expandAll: false,
      matches: carto, shownHeadings: shown,
    });
    const tiles = layout.rows.flatMap((row) => (row.kind === 'tiles' ? row.tiles : []));
    expect(tiles).toHaveLength(13);
    expect(layout.rows.filter((row) => row.kind === 'heading')).toHaveLength(4);
  });

  it('shows a heading that points at a matching page in a sheet', async () => {
    const sheet = buildModel(await rawFixture('sheet.pdf'));
    const index = new SearchIndex(sheet);
    const hits = index.query('problem 4')!;
    expect(labels(sheet, hits)).toContain('2');
    const shown = visibleHeadings(sheet, new Set([1]))!;
    const titles = sheet.headings.filter((h) => shown.has(h.id)).map((h) => h.title);
    expect(titles).toEqual(['2. Part 2', '2.1: Problem 4', '2.2: Problem 5', '2.3: Problem 6']);
  });
});
