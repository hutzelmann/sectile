import { describe, expect, it } from 'vitest';
import { buildModel, type RawDocument, type RawOutlineItem } from '../../src/core/model.js';
import { countName, deckStatistics, formatSize, outsideName, type StatisticsRow } from '../../src/core/statistics.js';
import { rawFixture } from './helpers.js';

const fixture = async (name: string) => deckStatistics(buildModel(await rawFixture(name)));
const titles = (rows: StatisticsRow[], kind = 'chapter' as const) =>
  rows.map((row) => row.heading?.title ?? outsideName(row.place!, kind));
const cells = (row: StatisticsRow) => [row.sections, row.subsections, row.slides, row.pages];

describe('rows', () => {
  it('has one row per chapter, the slides before them, and totals (scenario: Fixture deck)', async () => {
    const stats = await fixture('deck.pdf');
    expect(stats.kind).toBe('chapter');
    expect(titles(stats.rows)).toEqual([
      'Before the first chapter', '0. Organization', '1. Introduction', '2. Tidal Modelling', '3. Cartography',
    ]);
    expect(stats.rows.map((row) => row.slides)).toEqual([2, 13, 13, 13, 13]);
    expect(countName(stats.total.headings, stats.kind)).toBe('4 chapters');
    expect(stats.total.slides).toBe(54);
    expect(stats.total.pages).toBe(90);
  });

  it('goes down one level under a single chapter (scenario: One chapter)', async () => {
    const stats = await fixture('groups.pdf');
    expect(stats.kind).toBe('section');
    expect(stats.rows.map((row) => row.heading?.title ?? outsideName(row.place!, stats.kind))).toEqual([
      'Before the first section', '1.1 Docking Principles', '1.2 Case Studies', '1.3 Summary',
    ]);
    expect(stats.rows[0].slides).toBe(1);
    expect(countName(stats.total.headings, stats.kind)).toBe('3 sections');
    expect(stats.total.slides).toBe(32);
    expect(stats.rows.reduce((sum, row) => sum + row.slides, 0)).toBe(32);
  });

  it('goes down as far as there is one heading (scenario: One chapter of one section)', async () => {
    const stats = await fixture('small.pdf');
    expect(stats.kind).toBe('subsection');
    expect(stats.rows.map((row) => row.heading?.title ?? outsideName(row.place!, stats.kind))).toEqual([
      'Before the first subsection', 'Frame c', 'Frame d',
    ]);
    expect(stats.rows.map((row) => [row.slides, row.pages])).toEqual([[2, 2], [1, 3], [2, 2]]);
    expect(countName(stats.total.headings, stats.kind)).toBe('2 subsections');
    expect([stats.total.slides, stats.total.pages]).toEqual([5, 7]);
  });

  it('has no rows without headings (scenario: Plain PDF)', async () => {
    const stats = await fixture('plain.pdf');
    expect(stats.rows).toEqual([]);
    expect([stats.total.slides, stats.total.pages]).toEqual([5, 5]);
  });

  const leaf = (title: string, page: number): RawOutlineItem => ({ title, page, children: [] });
  const chapter = (title: string, page: number, pages: number[]): RawOutlineItem => ({
    title, page, children: pages.map((p, i) => leaf(`${title} slide ${i + 1}`, p)),
  });
  const raw = (outline: RawOutlineItem[], numPages: number): RawDocument => ({
    numPages, labels: Array.from({ length: numPages }, (_, i) => String(i + 1)), outline, title: null,
  });

  it('counts a closing slide after the last chapter in a row of its own', () => {
    const stats = deckStatistics(buildModel(raw([chapter('A', 0, [0, 1]), chapter('B', 2, [2, 3]), leaf('Thanks', 4)], 5)));
    expect(stats.rows.map((row) => row.heading?.title ?? outsideName(row.place!, stats.kind))).toEqual([
      'A', 'B', 'After the last chapter',
    ]);
    expect(stats.rows.map((row) => row.slides)).toEqual([2, 2, 1]);
  });

  it('names slides between chapters as outside the chapters', () => {
    const stats = deckStatistics(buildModel(raw([chapter('A', 0, [0, 1]), leaf('Break', 2), chapter('B', 3, [3, 4])], 5)));
    expect(stats.rows.map((row) => row.heading?.title ?? outsideName(row.place!, stats.kind))).toEqual([
      'A', 'B', 'Outside the chapters',
    ]);
    expect(stats.rows.reduce((sum, row) => sum + row.slides, 0)).toBe(5);
  });
});

describe('columns', () => {
  it('counts sections, subsections, slides and pages below a chapter (scenario: Presentation)', async () => {
    const stats = await fixture('deck.pdf');
    expect(stats.columns).toEqual({ sections: true, subsections: true, pages: true });
    const row = (title: string) => stats.rows.find((each) => each.heading?.title === title)!;
    expect(cells(row('1. Introduction'))).toEqual([3, 2, 13, 22]);
    expect(cells(row('0. Organization'))).toEqual([3, 0, 13, 22]);
    expect([stats.total.sections, stats.total.subsections, stats.total.slides, stats.total.pages]).toEqual([12, 2, 54, 90]);
  });

  it('leaves out Pages with one page per slide (scenario: Handout)', async () => {
    expect((await fixture('crs-handout.pdf')).columns.pages).toBe(false);
  });

  it('leaves out Subsections without groups (scenario: No subsections)', async () => {
    expect((await fixture('sections.pdf')).columns).toEqual({ sections: true, subsections: false, pages: true });
  });

  it('leaves out Sections when the rows are sections', async () => {
    expect((await fixture('groups.pdf')).columns).toEqual({ sections: false, subsections: true, pages: false });
  });
});

describe('file size', () => {
  it('writes megabytes with one decimal place (scenario: Large deck)', () => {
    expect(formatSize(20474319)).toBe('20.5 MB');
    expect(formatSize(1000000)).toBe('1.0 MB');
  });

  it('writes whole kilobytes below (scenario: Small PDF)', () => {
    expect(formatSize(50333)).toBe('50 kB');
    expect(formatSize(400)).toBe('1 kB');
  });

  it('never writes 1000 kB', () => {
    expect(formatSize(999999)).toBe('1.0 MB');
    expect(formatSize(999499)).toBe('999 kB');
  });
});

describe('names', () => {
  it('names a single row in the singular', () => {
    expect(countName(1, 'section')).toBe('1 section');
    expect(outsideName('before', 'chapter')).toBe('Before the first chapter');
  });
});
