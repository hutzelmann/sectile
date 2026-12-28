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

describe('the blocks of the web page\'s list', () => {
  it('shows the chapters as one lecture and the exams as a shelf', () => {
    const blocks = lecturesOf(files);
    expect(outline(blocks)).toEqual([['lecture', 4], ['shelf', 2]]);
    const lecture = lectureIn(blocks);
    expect(lecture).toMatchObject({ combined: true, shelf: null });
    // The order says where a PDF stands: no number before a title that tells it apart.
    expect(lecture.entries.map((item) => item.label)).toEqual(['Networks', 'Storage', 'Passages', 'Backups']);
    expect(lectureNote(lecture)).toBe('4 PDFs · 50 pages');
  });

  it('numbers the PDFs of a group whose titles are alike or missing', () => {
    const listed = [entry('a.pdf'), entry('b.pdf'), entry('c.pdf')].map((file, id) => ({ ...file, id }));
    const group = (titles: (string | null)[]) => [{ key: 'own:1', title: 'Mine', members: titles.map((title, id) => ({ id, title })) }];
    const labels = (titles: (string | null)[]) => lectureIn(lecturesOf(listed, { pinned: group(titles) })).entries.map((item) => item.label);
    expect(labels(['Chapter 1: Tides', 'Chapter 2: Knots', 'Chapter 3: Charts'])).toEqual(['Chapter 1: Tides', 'Chapter 2: Knots', 'Chapter 3: Charts']);
    expect(labels(['Notes', 'Notes', 'Charts'])).toEqual(['1 Notes', '2 Notes', '3 Charts']);
  });

  it('keeps a separated lecture above the other shelves, to be combined again', () => {
    const { key } = lectureIn(lecturesOf(files)).lecture;
    const blocks = lecturesOf(files, { apart: new Set([key]) });
    expect(outline(blocks)).toEqual([['lecture', 4], ['shelf', 2]]);
    expect(lectureIn(blocks).combined).toBe(false);
    expect(lectureNote(lectureIn(blocks))).toBe('4 separate PDFs');
  });

  it('takes the groups the visitor arranged before what the names propose', () => {
    const listed = files.map((file, id) => ({ ...file, id }));
    const chapters = names(lectureIn(lecturesOf(listed)));
    const ids = chapters.map((name) => listed.find((file) => file.name === name)!.id);
    // The second chapter first, and the third not said: the names put it beside the others, at the end.
    const pinned = [{ key: 'own:1', title: 'Mine', members: [ids[1], ids[0]].map((id) => ({ id, title: null })) }];
    const own = lectureIn(lecturesOf(listed, { pinned, alone: new Set([ids[3]]) }));
    expect(names(own)).toEqual([chapters[1], chapters[0], chapters[2]]);
    expect(own.lecture).toMatchObject({ key: 'own:1', title: 'Mine', by: 'own' });
    expect(own.lecture.sources.map((source) => source.key)).toEqual(['1', '2', '3']);
    // What was taken out stands with the other PDFs and is not offered to be combined by its shelf.
    const blocks = lecturesOf(listed, { pinned, alone: new Set([ids[3]]) });
    expect(blocks.filter((block) => block.kind === 'lecture')).toHaveLength(1);
    expect(blocks.flatMap(names)).toHaveLength(listed.length);
    // A group whose PDFs are gone is nothing.
    expect(lecturesOf(listed.filter((file) => !ids.includes(file.id)), { pinned }).every((block) => block.kind === 'shelf')).toBe(true);
  });

  it('proposes nothing before every first page was looked at', () => {
    const waiting = [...files.slice(0, -1), { ...files[files.length - 1], cover: null }];
    expect(lecturesOf(waiting).every((block) => block.kind === 'shelf')).toBe(true);
    // One that cannot be opened does not hold the others up, and stays in the list.
    const broken: Listed[] = [...files, { name: 'broken.pdf', pages: null, cover: null, problem: 'damaged' }];
    expect(names(lectureIn(lecturesOf(broken)))).toHaveLength(4);
    expect(lecturesOf(broken).flatMap(names)).toContain('broken.pdf');
  });

  it('offers to combine a shelf with slides that was not proposed: every PDF that stands on it, by their number', () => {
    const talks: Listed[] = [entry('talk-intro.pdf'), entry('talk-outlook.pdf'), sheet('talk-sheet.pdf'), { name: 'talk-broken.pdf', pages: null, cover: null, problem: 'damaged' }];
    const [shelf] = lecturesOf(talks) as ShelfBlock[];
    expect(shelf).toMatchObject({ kind: 'shelf', key: 'talk', combines: 3 });
    const blocks = lecturesOf(talks, { joined: new Set([shelf.key]) });
    // What cannot be opened is in no overview: it stays on the shelf.
    expect(outline(blocks)).toEqual([['lecture', 3], ['shelf', 1]]);
    expect(lectureIn(blocks)).toMatchObject({ combined: true, shelf: { key: 'talk', name: 'talk' } });
    expect(names(lectureIn(blocks))).toEqual(['talk-intro.pdf', 'talk-outlook.pdf', 'talk-sheet.pdf']);
  });

  it('gives a group combined from the PDFs that share nothing no name of the shelf', () => {
    const mixed = [entry('deck.pdf'), entry('outlook.pdf'), sheet('sheet.pdf')];
    const [shelf] = lecturesOf(mixed) as ShelfBlock[];
    expect(shelf).toMatchObject({ key: null, name: 'Other PDFs', combines: 3 });
    expect(lectureIn(lecturesOf(mixed, { joined: new Set([null]) })).shelf).toEqual({ key: null, name: null });
  });

  it('offers nothing to combine with one PDF of slides', () => {
    expect(lecturesOf([entry('talk-intro.pdf'), sheet('talk-sheet.pdf')])).toMatchObject([{ combines: 0 }]);
  });

  it('takes the lecture of a sections file, and proposes among the rest', () => {
    const sections = parseSections(['sectile: 1', 'title: Course', '', 'file: talk-b.pdf', 'title: First', '1 Start', '',
      'file: talk-a.pdf', 'title: Second', '1 Start', '', 'file: gone.pdf', '1 Start'].join('\n'));
    const blocks = lecturesOf([entry('talk-a.pdf'), entry('talk-b.pdf'), entry('net-1.pdf'), entry('net-2.pdf')], { sections });
    const lectures = blocks as LectureBlock[];
    expect(lectures.map((block) => [block.lecture.by, ...names(block)])).toEqual([
      ['names', 'net-1.pdf', 'net-2.pdf'], ['sections', 'talk-b.pdf', 'talk-a.pdf']]);
    expect(lectureNote(lectures[1])).toBe('2 PDFs · 20 pages · 1 more PDF is not here');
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
