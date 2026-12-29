import { describe, expect, it } from 'vitest';
import { parseSections } from '../../src/core/sections.js';
import { lectureNote, lecturesOf, type LectureBlock, type Listed, type ShelfBlock } from '../../web/collection.js';
import { lectureFiles } from '../fixtures/lecture.mjs';

const entry = (name: string, width = 16, height = 9, pages = 10): Listed => ({ name, pages, cover: { width, height }, problem: null });
const sheet = (name: string) => entry(name, 595, 842, 2);
const files = lectureFiles.filter((file) => !/Wide|Single/.test(file.name))
  .map((file) => entry(file.name, file.doc.size[0], file.doc.size[1], file.pages));

const names = (block: LectureBlock | ShelfBlock) => block.entries.map((item) => item.entry.name);
const outline = (blocks: (LectureBlock | ShelfBlock)[]) => blocks.map((block) => [block.kind, names(block).length]);
const lectureIn = (blocks: (LectureBlock | ShelfBlock)[]) => blocks.find((block): block is LectureBlock => block.kind === 'lecture')!;

/** The block that suggests a group, as the list shows it: PDFs that are in none, with one press to group them. */
const suggesting = (blocks: (LectureBlock | ShelfBlock)[]) => blocks.filter((block): block is ShelfBlock => block.kind === 'shelf' && block.suggests !== undefined);
/** What the reader gets by taking a suggestion: a group of their own, of those PDFs in that order under those numbers and titles. */
const taken = (block: ShelfBlock, key = 'own:1') => ({
  key, title: block.suggests!.title,
  members: block.suggests!.sources.map((source) => ({ id: (block.entries.find((item) => item.entry.name === source.name)!.entry as Listed & { id: number }).id, title: source.title, key: source.key })),
});

describe('the blocks of the web page\'s list', () => {
  const listed = files.map((file, id) => ({ ...file, id }));

  it('makes no group by itself: the chapters stand together and suggest one, the exams beside them', () => {
    const blocks = lecturesOf(listed);
    expect(outline(blocks)).toEqual([['shelf', 4], ['shelf', 2]]);
    const [chapters] = suggesting(blocks);
    expect(suggesting(blocks)).toHaveLength(1);
    // As the group would show them: in the order of their numbers, called by what follows the number.
    expect(chapters.entries.map((item) => item.label)).toEqual(['Networks', 'Storage', 'Passages', 'Backups']);
    expect(chapters.suggests).toMatchObject({ by: 'names', title: 'Offshore Sailings' });
    expect(chapters.suggests!.sources.map((source) => source.key)).toEqual(['1', '2', '3', '4']);
  });

  it('gives the group of before once the suggestion is taken: its order, titles, numbers and name', () => {
    const [chapters] = suggesting(lecturesOf(listed));
    const blocks = lecturesOf(listed, { pinned: [taken(chapters)] });
    expect(outline(blocks)).toEqual([['lecture', 4], ['shelf', 2]]);
    const lecture = lectureIn(blocks);
    // The order says where a PDF stands: no number before a title that tells it apart.
    expect(lecture.entries.map((item) => item.label)).toEqual(['Networks', 'Storage', 'Passages', 'Backups']);
    expect(lecture.lecture).toMatchObject({ title: 'Offshore Sailings', by: 'own' });
    expect(lecture.lecture.sources.map((source) => source.key)).toEqual(['1', '2', '3', '4']);
    expect(lectureNote(lecture)).toBe('4 PDFs · 50 pages');
    expect(suggesting(blocks)).toHaveLength(0);
  });

  it('suggests each family of numbered PDFs for itself', () => {
    const two = [entry('net-1.pdf'), entry('net-2.pdf'), entry('tide-1.pdf'), entry('tide-2.pdf'), entry('tide-3.pdf'), sheet('exam.pdf')];
    expect(suggesting(lecturesOf(two)).map((block) => [block.suggests!.title, ...names(block)])).toEqual([
      ['net', 'net-1.pdf', 'net-2.pdf'], ['tide', 'tide-1.pdf', 'tide-2.pdf', 'tide-3.pdf']]);
  });

  it('keeps a year in what the PDFs of a suggested group are called, and drops a number that only counts them', () => {
    const called = (...files: string[]) => suggesting(lecturesOf(files.map((file) => entry(file))))[0].entries.map((item) => item.label);
    expect(called('Talk-2025-Winter.pdf', 'Talk-2026-Summer.pdf')).toEqual(['2025 Winter', '2026 Summer']);
    expect(called('Talk-2025-Winter.pdf', 'Talk-2026-Winter.pdf')).toEqual(['2025 Winter', '2026 Winter']);
    expect(called('bread-1-ingredients.pdf', 'bread-2-dough.pdf')).toEqual(['ingredients', 'dough']);
  });

  it('numbers the PDFs of a group whose titles are alike or missing', () => {
    const three = [entry('a.pdf'), entry('b.pdf'), entry('c.pdf')].map((file, id) => ({ ...file, id }));
    const group = (titles: (string | null)[]) => [{ key: 'own:1', title: 'Mine', members: titles.map((title, id) => ({ id, title })) }];
    const labels = (titles: (string | null)[]) => lectureIn(lecturesOf(three, { pinned: group(titles) })).entries.map((item) => item.label);
    expect(labels(['Chapter 1: Tides', 'Chapter 2: Knots', 'Chapter 3: Charts'])).toEqual(['Chapter 1: Tides', 'Chapter 2: Knots', 'Chapter 3: Charts']);
    expect(labels(['Notes', 'Notes', 'Charts'])).toEqual(['1 Notes', '2 Notes', '3 Charts']);
  });

  it('keeps a group as the visitor arranged it, and only suggests that a PDF whose number continues it joins', () => {
    const chapters = names(suggesting(lecturesOf(listed))[0]);
    const ids = chapters.map((name) => listed.find((file) => file.name === name)!.id);
    // The second chapter first; the third and fourth are in no group.
    const pinned = [{ key: 'own:1', title: 'Mine', members: [ids[1], ids[0]].map((id) => ({ id, title: null })) }];
    const blocks = lecturesOf(listed, { pinned });
    const own = lectureIn(blocks);
    expect(names(own)).toEqual([chapters[1], chapters[0]]);
    expect(own.lecture).toMatchObject({ key: 'own:1', title: 'Mine', by: 'own' });
    expect(own.lecture.sources.map((source) => source.key)).toEqual(['1', '2']);
    expect(blocks.filter((block) => block.kind === 'lecture')).toHaveLength(1);
    expect(blocks.flatMap(names)).toHaveLength(listed.length);
    const [more] = suggesting(blocks);
    expect(names(more)).toEqual([chapters[2], chapters[3]]);
    expect(more.suggests!.joins).toBe('own:1');
  });

  it('keeps a group that holds no PDF, last of the groups; and one whose PDFs are gone likewise', () => {
    const [chapters] = suggesting(lecturesOf(listed));
    const blocks = lecturesOf(listed, { pinned: [{ key: 'own:2', title: null, members: [] }, taken(chapters)] });
    expect(outline(blocks)).toEqual([['lecture', 4], ['lecture', 0], ['shelf', 2]]);
    expect(lectureNote(blocks[1] as LectureBlock)).toBe('');
    const gone = lecturesOf(listed.slice(0, 1), { pinned: [{ key: 'own:1', title: 'Mine', members: [{ id: 99, title: null }] }] });
    expect(outline(gone)).toEqual([['lecture', 0], ['shelf', 1]]);
  });

  it('suggests nothing before every first page was looked at', () => {
    const waiting = [...files.slice(0, -1), { ...files[files.length - 1], cover: null }];
    expect(lecturesOf(waiting).some((block) => block.kind === 'lecture' || block.key?.startsWith('suggested:'))).toBe(false);
    // One that cannot be opened does not hold the others up, and stays in the list.
    const broken: Listed[] = [...files, { name: 'broken.pdf', pages: null, cover: null, problem: 'damaged' }];
    expect(names(suggesting(lecturesOf(broken))[0])).toHaveLength(4);
    expect(lecturesOf(broken).flatMap(names)).toContain('broken.pdf');
  });

  it('suggests to group a shelf with slides that have no numbers: every PDF that stands on it and can be read, by their names', () => {
    const talks: Listed[] = [entry('talk-intro.pdf'), entry('talk-outlook.pdf'), sheet('talk-sheet.pdf'), { name: 'talk-broken.pdf', pages: null, cover: null, problem: 'damaged' }];
    const [shelf] = lecturesOf(talks) as ShelfBlock[];
    expect(shelf).toMatchObject({ kind: 'shelf', key: 'talk', suggests: { title: 'talk' } });
    // What cannot be opened is in no overview: it stays on the shelf.
    expect(shelf.suggests!.sources.map((source) => source.name)).toEqual(['talk-intro.pdf', 'talk-outlook.pdf', 'talk-sheet.pdf']);
    expect(names(shelf)).toHaveLength(4);
  });

  it('suggests nothing for the PDFs that share nothing: their names give no reason', () => {
    const mixed = [entry('deck.pdf'), entry('outlook.pdf'), sheet('sheet.pdf')];
    const [shelf] = lecturesOf(mixed) as ShelfBlock[];
    expect(shelf).toMatchObject({ key: null, name: 'Other PDFs' });
    expect(shelf.suggests).toBeUndefined();
    expect(names(shelf)).toHaveLength(3);
  });

  it('suggests nothing with one PDF of slides', () => {
    expect(suggesting(lecturesOf([entry('talk-intro.pdf'), sheet('talk-sheet.pdf')]))).toHaveLength(0);
  });

  it('takes the group of a sections file, and suggests among the rest', () => {
    const sections = parseSections(['sectile: 1', 'title: Course', '', 'file: talk-b.pdf', 'title: First', '1 Start', '',
      'file: talk-a.pdf', 'title: Second', '1 Start', '', 'file: gone.pdf', '1 Start'].join('\n'));
    const blocks = lecturesOf([entry('talk-a.pdf'), entry('talk-b.pdf'), entry('net-1.pdf'), entry('net-2.pdf')], { sections });
    const [lecture] = blocks.filter((block): block is LectureBlock => block.kind === 'lecture');
    expect([lecture.lecture.by, ...names(lecture)]).toEqual(['sections', 'talk-b.pdf', 'talk-a.pdf']);
    expect(lectureNote(lecture)).toBe('2 PDFs · 20 pages · 1 more PDF is not here');
    expect(suggesting(blocks).map(names)).toEqual([['net-1.pdf', 'net-2.pdf']]);
  });

  it('takes the PDFs of a group that a file of before says are shown separately for PDFs in no group', () => {
    const text = 'sectile: 1\n\nfile: tide-1.pdf\npages: 2\ngroup: Tides\nshown: separately\n\nfile: tide-2.pdf\npages: 2\ngroup: Tides\n\nfile: c.pdf\npages: 2\ngroup: Reefs\n\nfile: d.pdf\npages: 2\ngroup: Reefs\n';
    const blocks = lecturesOf([entry('tide-1.pdf'), entry('tide-2.pdf'), entry('c.pdf'), entry('d.pdf')], { sections: parseSections(text) });
    expect(blocks.filter((block) => block.kind === 'lecture').map(names)).toEqual([['c.pdf', 'd.pdf']]);
    // They can be grouped again with one press.
    expect(suggesting(blocks).map(names)).toEqual([['tide-1.pdf', 'tide-2.pdf']]);
  });

  it('says the count once: not again under a group that is called by it', () => {
    const [one, two] = [[entry('a.pdf')], [entry('a.pdf'), entry('b.pdf')]].map((list) =>
      lectureIn(lecturesOf(list.map((file, id) => ({ ...file, id })), { pinned: [{ key: 'own:1', title: null, members: list.map((_, id) => ({ id, title: null })) }] })));
    expect(lectureNote({ ...two, name: '2 PDFs' })).toBe('20 pages');
    // A group of one PDF is called as that PDF; a name that happens to read "1 PDF" is a name.
    expect(lectureNote({ ...one, name: 'a' })).toBe('1 PDF · 10 pages');
    expect(lectureNote({ ...one, name: '1 PDF' })).toBe('1 PDF · 10 pages');
    // The list counts a page that builds up in steps once, as the overview does.
    expect(lectureNote({ ...one, name: 'a' }, () => 6)).toBe('1 PDF · 6 pages');
  });
});
