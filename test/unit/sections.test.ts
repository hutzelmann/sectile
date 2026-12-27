import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildModel, type RawOutlineItem } from '../../src/core/model.js';
import { blockFor, formatSections, outlineOf, parseSections, versionProblem, answerSummary, countSections, mendSentence, readAnswer } from '../../src/core/sections.js';
import { lecturesOfSections } from '../../src/core/lectures.js';
import { rawFixture } from './helpers.js';

const fixture = (name: string) => readFileSync(new URL(`../fixtures/static/${name}`, import.meta.url), 'utf8');
const entries = (text: string) => parseSections(text).files[0].lines.map(({ indent, page, title }) => [indent, page, title]);

const DECK = { pages: 36, slides: 36 };
const outline = (text: string, pdf = DECK) => outlineOf(parseSections(text).files[0] ?? { file: null, pages: null, title: null, lines: [] }, pdf);
const messages = (text: string, pdf = DECK) => outline(text, pdf).problems.map((problem) => problem.message);

describe('reading a sections file', () => {
  it('reads the file of the flat deck', () => {
    const file = parseSections(fixture('flat-deck.sections.txt'));
    expect(file.version).toBe(1);
    expect(file.files).toHaveLength(1);
    expect(file.files[0]).toMatchObject({ file: 'flat-deck.pdf', pages: 36, title: null });
    expect(file.files[0].lines).toHaveLength(40);
    expect(file.files[0].lines[3]).toEqual({ line: 8, indent: 2, page: 4, title: 'Layers' });
  });

  it('reads two PDFs with their titles', () => {
    const file = parseSections(fixture('talk.sections.txt'));
    expect(file.title).toBe('A generated harbour course');
    expect(file.files.map(({ file, pages, title }) => [file, pages, title])).toEqual([
      ['talk_part1.pdf', 12, 'Organization and principles'],
      ['talk_part2.pdf', 9, 'Models and cartography'],
    ]);
    expect(file.files.map(({ lines }) => lines.length)).toEqual([14, 11]);
  });

  it('reads only the code blocks where there are any', () => {
    const text = 'Here they are:\n\n```text\nsectile: 1\nfile: a.pdf\npages: 2\n1 One\n  2 Two\n```\n\n2 headings are my own reading.\n';
    expect(entries(text)).toEqual([[0, 1, 'One'], [2, 2, 'Two']]);
  });

  it('skips a key of a later version and any other line', () => {
    const text = 'file: a.pdf\ncolour exam: red\nnote: x\n\n(and so on)\n1 One\n';
    expect(entries(text)).toEqual([[0, 1, 'One']]);
  });

  it('takes a text without key lines as one block', () => {
    const file = parseSections('1 One\n2 Two\n');
    expect(file).toMatchObject({ version: null, title: null });
    expect(file.files).toMatchObject([{ file: null, pages: null, title: null }]);
  });

  it('forgives tabs, bullets and marks after the number', () => {
    expect(entries('- 1. One\n\t* 2: Two\r\n\t\t• 3) Three\n  4 2.1 Four  \n')).toEqual([
      [0, 1, 'One'], [2, 2, 'Two'], [4, 3, 'Three'], [2, 4, '2.1 Four'],
    ]);
  });

  it('reads no entry from a line that only starts like a number', () => {
    expect(parseSections('2.3 a number of a section\n2.3\n12a\n').files).toEqual([]);
  });

  it('reads a page number alone as a slide without a title', () => {
    expect(entries('1 A\n  2\n  3.\n  - 4  \n')).toEqual([[0, 1, 'A'], [2, 2, ''], [2, 3, ''], [2, 4, '']]);
  });

  it('keeps no page count that is none', () => {
    expect(parseSections('sectile: one\nfile: a.pdf\npages: about 12\n').files[0].pages).toBeNull();
    expect(parseSections('\uFEFFsectile: 1\n').version).toBe(1);
  });
});

describe('the outline of a block', () => {
  it('nests the entries of the flat deck, pages from 0', () => {
    const { items, problems } = outline(fixture('flat-deck.sections.txt'));
    expect(problems).toEqual([]);
    expect(items).toHaveLength(6);
    expect(items[2]).toMatchObject({ title: 'Networks', page: 2 });
    expect(items[2].children[0]).toMatchObject({ title: 'Layers', page: 3, children: [{ title: 'The layer model', page: 3, children: [] }, {}, {}] });
  });

  it('reads four spaces as two', () => {
    const text = fixture('flat-deck.sections.txt');
    expect(outline(text.replace(/^ +/gm, (spaces) => spaces + spaces))).toEqual(outline(text));
  });

  it('takes a jump of several levels for one, and keeps the lines after it beside it', () => {
    const { items } = outline('1 A\n      2 B\n      3 C\n  4 D\n5 E\n');
    expect(items).toMatchObject([{ title: 'A', children: [{ title: 'B', children: [] }, { title: 'C' }, { title: 'D' }] }, { title: 'E' }]);
  });

  it('wants a title of a heading', () => {
    expect(messages('1\n  2 B\n3 C\n  4\n')).toEqual(['Line 1: page 1 has entries below it and no title. A heading needs a title.']);
  });

  it('wants an entry', () => {
    expect(messages('nothing here')).toEqual(['No line of this text is an entry. A line looks like: 12 Title of the page']);
  });

  it('refuses a page the PDF does not have, and judges the order without it', () => {
    expect(outline('1 A\n  212 B\n  2 C\n  0 D\n', { pages: 148, slides: 148 }).problems).toEqual([
      { line: 2, message: 'Line 2: page 212, but the PDF has 148 pages.' },
      { line: 4, message: 'Line 4: page 0, but the PDF has 148 pages.' },
    ]);
  });

  it('refuses a page that goes back', () => {
    expect(messages('1 A\n  8 B\n  5 C\n  6 D\n')).toEqual([
      'Line 3: page 5 comes after page 8. Entries follow the pages.',
      'Line 4: page 6 comes after page 8. Entries follow the pages.',
    ]);
  });

  it('refuses one level with as many lines as half the slides', () => {
    expect(messages('1 A\n2 B\n', { pages: 4, slides: 4 })).toEqual(['This text has no headings: every line is on the same level, one for nearly every page. A heading stands on a level of its own, with its pages indented below it.']);
    expect(messages('1 A\n2 B\n', { pages: 5, slides: 5 })).toEqual([]);
  });

  it('takes one level in a short PDF as headings, unless it has a line for every page', () => {
    const read = (lines: string, pages: number) => readAnswer(`sectile: 1\nfile: exam.pdf\npages: ${pages}\n${lines}`, [{ name: 'exam.pdf', pages }]);
    expect(read('1 Task 1\n3 Task 2\n5 Task 3\n', 6).problems).toEqual([]);
    expect(read('1 Task 1\n3 Task 2\n5 Task 3\n', 6).fits[0].items.every((item) => item.branch)).toBe(true);
    expect(read('1 A\n2 B\n3 C\n4 D\n', 4).problems[0]).toContain('This text has no headings');
    // A list that names no PDF is no answer in the format: it stays refused.
    expect(messages('1 A\n2 B\n', { pages: 4, slides: 4 })[0]).toContain('This text has no headings');
  });

  it('takes a few entries on one level as headings over their pages, as the tasks of an exam', () => {
    const read = readAnswer('sectile: 1\nfile: exam.pdf\npages: 12\n1 Task 1\n4 Task 2\n9 Task 3\n', [{ name: 'exam.pdf', pages: 12 }]);
    expect(read.problems).toEqual([]);
    expect(read.fits[0].items.map(({ title, branch, children }) => [title, branch, children.length])).toEqual([['Task 1', true, 0], ['Task 2', true, 0], ['Task 3', true, 0]]);
    expect(answerSummary(read, [{ name: 'exam.pdf', pages: 12 }])).toBe('3 chapters for 12 pages');
    const model = buildModel({ numPages: 12, labels: null, outline: read.fits[0].items, title: null });
    expect(model.headings.map((heading) => [heading.title, heading.frameIndex])).toEqual([['Task 1', 0], ['Task 2', 3], ['Task 3', 8]]);
    expect(model.frames).toHaveLength(12);
  });

  it('warns of an answer that seems cut off, and shows what there is', () => {
    const pdf = [{ name: 'a.pdf', pages: 36 }];
    const cut = readAnswer('```\nsectile: 1\nfile: a.pdf\npages: 36\n1 Start\n  1 First\n  2 Second\n3 Next\n  3 Third\n  11 Exerc', pdf);
    expect(cut.fits).toHaveLength(1);
    expect(cut.warnings).toEqual(['The answer ends inside its code block: it may be cut off.', 'The last entry is page 11 of 36. The answer may be cut off.']);
    expect(readAnswer('sectile: 1\nfile: a.pdf\npages: 36\n1 Start\n  1 First\n20 End\n  20 Last\n', pdf).warnings).toEqual([]);
  });

  it('says of a text that fits nothing and has no first line that it may not be the format', () => {
    expect(readAnswer('1. Introduction (slides 1-2)\n2. Middle\n3. End\n', [{ name: 'a.pdf', pages: 5 }]).problems.at(-1)).toBe('The text has no line "sectile: 1": the answer may not be in the format asked for.');
  });

  it('refuses a later version', () => {
    expect(versionProblem(parseSections('sectile: 2\n'))?.message).toBe('This file is of version 2. This sectile reads version 1.');
    expect(versionProblem(parseSections('sectile: 1\n'))).toBeNull();
    expect(versionProblem(parseSections('1 A\n'))).toBeNull();
  });
});

describe('the block of a PDF', () => {
  const blocks = (...list: [string, number][]) =>
    parseSections(list.map(([name, pages]) => `file: ${name}\npages: ${pages}\n1 A\n`).join('\n'));
  const chosen = (file: ReturnType<typeof blocks>, name: string, pages: number, strict = false, alone?: boolean) => {
    const choice = blockFor(file, { name, pages, alone }, strict);
    return choice.block ? [choice.block.file, choice.renamed, choice.note] : choice.why;
  };

  it('goes by name, without case and .pdf', () => {
    expect(chosen(blocks(['a.pdf', 36], ['b.pdf', 36]), 'B.PDF', 36)).toEqual(['b.pdf', null, null]);
    expect(chosen(blocks(['b', 36]), 'b.pdf', 36)).toEqual(['b', null, null]);
  });

  it('takes the only block for a renamed PDF, and says whose it was', () => {
    expect(chosen(blocks(['talk.pdf', 36]), 'talk-final.pdf', 36)).toEqual(['talk.pdf', 'talk.pdf', null]);
    expect(blockFor(parseSections('1 A\n'), { name: 'x.pdf', pages: 4 })).toMatchObject({ renamed: null, block: { file: null } });
  });

  it('refuses another page count, with both numbers', () => {
    expect(chosen(blocks(['talk.pdf', 36]), 'talk.pdf', 35))
      .toBe('These sections were made for 36 pages; this PDF has 35. The PDF has changed since.');
    expect(chosen(parseSections('pages: 36\n1 A\n'), 'talk.pdf', 35)).toBe('These sections were made for 36 pages; this PDF has 35.');
  });

  it('takes the only one of several with the page count, and says so', () => {
    expect(chosen(blocks(['os-1-networks.pdf', 36], ['b.pdf', 52]), 'c.pdf', 36))
      .toEqual(['os-1-networks.pdf', 'os-1-networks.pdf', 'Taken from the sections for os-1-networks.pdf, which has the same number of pages.']);
  });

  it('names the PDFs it has sections for', () => {
    expect(chosen(blocks(['a.pdf', 36], ['b.pdf', 52]), 'c.pdf', 9)).toBe('This text has sections for a.pdf, b.pdf, none for c.pdf.');
    expect(chosen(blocks(['a.pdf', 36], ['b.pdf', 36]), 'c.pdf', 36)).toBe('This text has sections for a.pdf, b.pdf, none for c.pdf.');
    expect(chosen(blocks(['a.pdf', 36]), 'c.pdf', 9)).toBe('This text has sections for a.pdf, none for c.pdf.');
  });

  it('guesses nothing when strict', () => {
    const talk = parseSections(fixture('talk.sections.txt'));
    expect(blockFor(talk, { name: 'talk_notes.pdf', pages: 12 }, true).block).toBeNull();
    expect(chosen(blocks(['part1.pdf', 12]), 'part2.pdf', 12, true)).toBe('This text has sections for part1.pdf, none for part2.pdf.');
  });

  it('gives the only block to the only PDF also when strict', () => {
    expect(chosen(blocks(['talk.pdf', 36]), 'talk-final.pdf', 36, true, true)).toEqual(['talk.pdf', 'talk.pdf', null]);
  });
});

describe('writing a sections file', () => {
  const again = (text: string) => {
    const file = parseSections(text);
    return formatSections({
      title: file.title,
      files: file.files.map((block) => ({
        file: block.file!, pages: block.pages!, title: block.title,
        items: outlineOf(block, { pages: block.pages!, slides: block.pages! }).items,
      })),
    });
  };

  it.each(['flat-deck.sections.txt', 'talk.sections.txt', 'untitled-deck.sections.txt'])('writes %s as it was read', (name) => {
    expect(again(fixture(name))).toBe(fixture(name));
  });

  it('gives the same outline after a round trip', async () => {
    const raw = await rawFixture('groups.pdf');
    const text = formatSections({ files: [{ file: 'groups.pdf', pages: raw.numPages, items: raw.outline }] });
    const { items } = outlineOf(parseSections(text).files[0], { pages: raw.numPages, slides: raw.numPages });
    const bare = (list: readonly RawOutlineItem[]): unknown[] => list.map(({ title, page, children }) => [title, page, bare(children)]);
    expect(bare(items)).toEqual(bare(raw.outline));
  });

  it('leaves out an entry without a page, and keeps every title on its line', () => {
    const items = [
      { title: 'Lost', page: null, children: [{ title: 'With it', page: 0, children: [] }] },
      { title: ' Two\nlines ', page: 0, children: [{ title: '', page: 1, children: [] }] },
    ];
    expect(formatSections({ files: [{ file: 'a.pdf', pages: 2, items }] }))
      .toBe('sectile: 1\n\nfile: a.pdf\npages: 2\n1 Two lines\n  2\n');
  });

  it('moves what lies below a heading without a title up a level', () => {
    const items = [{ title: '', page: 0, children: [{ title: 'B', page: 1, children: [] }] }];
    expect(formatSections({ files: [{ file: 'a.pdf', pages: 2, items }] })).toBe('sectile: 1\n\nfile: a.pdf\npages: 2\n2 B\n');
  });

  it('writes what a PDF is called, where it belongs and what it is, and reads it back', () => {
    const text = formatSections({ files: [
      { file: 'a.pdf', pages: 2, title: 'Tides', group: 'Harbours', kind: 'lecture', items: [] },
      { file: 'b.pdf', pages: 3, group: '', items: [] },
      { file: 'c.pdf', pages: 4, items: [] },
    ] });
    expect(text).toBe('sectile: 1\n\nfile: a.pdf\npages: 2\ntitle: Tides\ngroup: Harbours\nkind: lecture\n\nfile: b.pdf\npages: 3\ngroup: -\n\nfile: c.pdf\npages: 4\n');
    expect(parseSections(text).files.map(({ group, kind }) => [group, kind])).toEqual([['Harbours', 'lecture'], ['', undefined], [undefined, undefined]]);
  });
});

describe('readAnswer', () => {
  const block = (name: string, pages: number) => `file: ${name}\npages: ${pages}\n1 Start\n  1 First\n  2 Second\n3 End\n  3 Third\n`;
  const one = [{ name: 'a.pdf', pages: 5 }];
  const two = [{ name: 'a.pdf', pages: 5 }, { name: 'b.pdf', pages: 9 }];

  it('gives one PDF its sections, also from the only block of another name', () => {
    const read = readAnswer(`sectile: 1\n${block('other.pdf', 5)}`, one);
    expect(read.problems).toEqual([]);
    expect(read.fits.map(({ name }) => name)).toEqual(['a.pdf']);
    expect(countSections(read.fits[0].items)).toBe(2);
    expect(answerSummary(read, one)).toBe('2 chapters for 5 pages');
  });

  it('names what does not fit one PDF as the checks say it', () => {
    expect(readAnswer(`sectile: 1\n${block('a.pdf', 7)}`, one)).toEqual({ fits: [], problems: ['The answer counts 7 pages; this PDF has 5.'], warnings: [], named: { title: null, pdfs: [] } });
    expect(readAnswer('sectile: 1\nfile: a.pdf\n', [{ name: 'a.pdf', pages: 9 }]).problems).toEqual(['No line of this text is an entry. A line looks like: 12 Title of the page']);
    // A short PDF may have no chapters: its header lines alone are an answer, with nothing to add.
    const short = readAnswer('sectile: 1\nfile: a.pdf\npages: 5\n', one);
    expect([short.problems, short.fits]).toEqual([[], []]);
    expect(answerSummary(short, one)).toBeNull();
    expect(readAnswer('sectile: 9\n1 A\n', one).fits).toEqual([]);
    expect(answerSummary(readAnswer('nothing', one), one)).toBeNull();
  });

  it('gives each of several PDFs the block of its own name only, and names the rest', () => {
    const all = readAnswer(`sectile: 1\n${block('a.pdf', 5)}\n${block('B.PDF', 9)}`, two);
    expect(all.problems).toEqual([]);
    expect(answerSummary(all, two)).toBe('4 chapters for all 2 PDFs');
    const cut = readAnswer(`sectile: 1\n${block('a.pdf', 5)}`, two);
    expect(cut.fits.map(({ name }) => name)).toEqual(['a.pdf']);
    expect(cut.problems).toEqual(['b.pdf: the answer has no sections for it.']);
    expect(answerSummary(cut, two)).toBe('2 chapters for 1 of 2 PDFs');
    const wrong = readAnswer(`sectile: 1\n${block('a.pdf', 5)}\n${block('b.pdf', 3)}`, two);
    expect(wrong.problems).toEqual(['b.pdf: The answer counts 3 pages; this PDF has 9.']);
  });

  it('takes an answer of titles alone, and says what it calls the PDFs', () => {
    const read = readAnswer('sectile: 1\ntitle: Harbours\n\nfile: a.pdf\npages: 5\ntitle: Tides\ngroup: Harbours\nkind: lecture\n\nfile: b.pdf\npages: 9\ngroup: -\nkind: exam\n', two);
    expect([read.fits, read.problems]).toEqual([[], []]);
    expect(read.named).toEqual({ title: 'Harbours', pdfs: [
      { name: 'a.pdf', title: 'Tides', group: 'Harbours', kind: 'lecture' },
      { name: 'b.pdf', title: null, group: '', kind: 'exam' },
    ] });
    expect(answerSummary(read, two)).toBe('Titles for 2 PDFs');
  });

  it('skips key lines it does not know, and lines of the known keys before the first PDF', () => {
    const read = readAnswer(`sectile: 1\nkind: lecture\nlanguage: en\nterm: one\n${block('a.pdf', 5)}short: A\n`, one);
    expect(read.problems).toEqual([]);
    expect(read.named.pdfs).toEqual([]);
    expect(countSections(read.fits[0].items)).toBe(2);
  });

  it('asks a PDF that has its sections for its names only', () => {
    const asked = [{ name: 'a.pdf', pages: 5 }, { name: 'b.pdf', pages: 9, sectioned: true }];
    // Nothing for it is no problem.
    const without = readAnswer(`sectile: 1\n${block('a.pdf', 5)}`, asked);
    expect(without.problems).toEqual([]);
    expect(answerSummary(without, asked)).toBe('2 chapters for 1 PDF');
    expect(answerSummary(readAnswer(`sectile: 1\n${block('a.pdf', 5)}`, [...asked, { name: 'c.pdf', pages: 9 }]), [...asked, { name: 'c.pdf', pages: 9 }])).toBe('2 chapters for 1 of 2 PDFs without sections');
    // Entries for it are not taken; what it is called is.
    const withEntries = readAnswer(`sectile: 1\n${block('a.pdf', 5)}\nfile: b.pdf\npages: 9\ntitle: Berths\n1 A\n  2 B\n`, asked);
    expect(withEntries.fits.map(({ name }) => name)).toEqual(['a.pdf']);
    expect(withEntries.named.pdfs).toEqual([{ name: 'b.pdf', title: 'Berths', group: null, kind: null }]);
  });

  it('lets a PDF whose sections were added keep them where a new answer does not name it', () => {
    const asked = [{ name: 'a.pdf', pages: 5, added: true }, { name: 'b.pdf', pages: 9, added: true }];
    const one = readAnswer(`sectile: 1\n${block('a.pdf', 5)}`, asked);
    expect(one.problems).toEqual([]);
    expect(one.fits.map(({ name }) => name)).toEqual(['a.pdf']);
    // An answer that names it and does not fit is still a problem.
    expect(readAnswer(`sectile: 1\n${block('a.pdf', 5)}\n${block('b.pdf', 7)}`, asked).problems).toEqual(['b.pdf: The answer counts 7 pages; this PDF has 9.']);
  });

  it('writes a sentence to send back to the assistant', () => {
    expect(mendSentence(['Line 9: page 40, but the PDF has 36 pages.']))
      .toBe('Your answer does not fit yet. Line 9: page 40, but the PDF has 36 pages. Please send the complete answer again, corrected, in the same format.');
  });
});

describe('headings that carry a printed number', () => {
  const text = `sectile: 1

file: sailing.pdf
pages: 14
1 Sailing for Beginners
2 Chapter 3.1 Knots
  3 The bowline
  4 12 knots to know
5 Chapter 3.2 Rigging
  5 3.2.1 Standing rigging
    6 Shrouds and stays
    7 2024 in review
  8 3.2.2 Running rigging
    9 Halyards
    10 Sheets
11 4 Weather
  12 Reading the sky
  13 4.1
14 Thanks
`;
  const pdf = { name: 'sailing.pdf', pages: 14 };

  it('reads the first number as the page and leaves the second in the title', () => {
    expect(entries('12 3.1 Rigging\n  13 Chapter 3.1 Rigging\n  14. 3. Rigging\n  - 15: 2 Rigging\n  16 3.1\n  17 12\n')).toEqual([
      [0, 12, '3.1 Rigging'], [2, 13, 'Chapter 3.1 Rigging'], [2, 14, '3. Rigging'], [2, 15, '2 Rigging'], [2, 16, '3.1'], [2, 17, '12'],
    ]);
  });

  it('takes no number of a chapter for a page: a line without a page number is no entry', () => {
    expect(entries('1 Start\n3.1 Rigging\n  2 Shrouds\n')).toEqual([[0, 1, 'Start'], [2, 2, 'Shrouds']]);
  });

  it('gives the headings to the viewer as written, numbered on one level or on all', () => {
    const read = readAnswer(text, [pdf]);
    expect(read.problems).toEqual([]);
    const model = buildModel({ numPages: 14, labels: null, outline: read.fits[0].items, title: null });
    expect(model.headings.map(({ title, rank }) => [rank, title])).toEqual([
      [1, 'Chapter 3.1 Knots'], [1, 'Chapter 3.2 Rigging'], [2, '3.2.1 Standing rigging'], [2, '3.2.2 Running rigging'], [1, '4 Weather'],
    ]);
    // A title of a slide that begins with a number is no number of a chapter, and stays whole too.
    expect([3, 6, 12].map((index) => model.frames[index].title)).toEqual(['12 knots to know', '2024 in review', '4.1']);
  });

  it('writes them back as they were read', () => {
    const { items } = readAnswer(text, [pdf]).fits[0];
    expect(formatSections({ files: [{ file: 'sailing.pdf', pages: 14, items }] })).toBe(text);
  });
});

describe('a PDF that bears the title of the whole', () => {
  const pdfs = [{ name: 'a.pdf', pages: 9 }, { name: 'b.pdf', pages: 9 }, { name: 'c.pdf', pages: 9 }];
  const block = (name: string, title: string, entries: string, group = '') =>
    `file: ${name}\npages: 9\ntitle: ${title}\n${group}${entries}\n`;
  const part = (n: number, word: string) => `1 Part ${n}: ${word}\n2 First\n  2 One\n  3 Two\n5 Second\n  5 Three`;
  const answer = (first: string) => `sectile: 1\ntitle: Sailing for Beginners\n\n${first}\n${block('b.pdf', 'Part 1: Knots', part(1, 'Knots'))}\n${block('c.pdf', 'Part 2: Rigging', part(2, 'Rigging'))}`;
  const course = '1 Sailing for Beginners\n2 Part 0: The Boat\n3 First\n  3 One\n  4 Two\n5 Second\n  5 Three';

  it('is said where a page of it names it as the others are named', () => {
    const read = readAnswer(answer(block('a.pdf', 'Sailing for Beginners', course)), pdfs);
    expect(read.problems).toEqual([]);
    expect(read.fits).toHaveLength(3);
    expect(read.warnings).toEqual(['a.pdf: its title is that of the whole, "Sailing for Beginners", but page 2 names it "Part 0: The Boat", as the other PDFs are named. You can change its line "title:".']);
  });

  it('is said of the title of its group too, in another spelling', () => {
    const grouped = block('a.pdf', 'sailing for beginners', course, 'group: Sailing for Beginners\n');
    expect(readAnswer(answer(grouped).replace('title: Sailing for Beginners\n\n', '\n'), pdfs).warnings).toHaveLength(1);
  });

  it('is not said of a PDF that has only the name of the whole', () => {
    const handout = '1 Sailing for Beginners\n2 Knots\n  2 One\n  3 Two\n5 Rigging\n  5 Three';
    expect(readAnswer(answer(block('a.pdf', 'Sailing for Beginners', handout)), pdfs).warnings).toEqual([]);
    // Nor where it lists the parts by their names: these are the names of the others.
    const contents = '1 Sailing for Beginners\n2 Part 1: Knots\n  2 One\n  3 Two\n5 Part 2: Rigging\n  5 Three';
    expect(readAnswer(answer(block('a.pdf', 'Sailing for Beginners', contents)), pdfs).warnings).toEqual([]);
  });

  it('is not said of a PDF with a title of its own, or of one PDF alone', () => {
    expect(readAnswer(answer(block('a.pdf', 'Part 0: The Boat', course)), pdfs).warnings).toEqual([]);
    expect(readAnswer(`sectile: 1\ntitle: Sailing for Beginners\n${block('a.pdf', 'Sailing for Beginners', course)}`, [pdfs[0]]).warnings).toEqual([]);
  });
});


describe('PDFs of a group shown separately', () => {
  const file = (shown: string) => `sectile: 1\n\nfile: a.pdf\npages: 2\ngroup: Tides\n${shown}\n1 A\n\nfile: b.pdf\npages: 2\ngroup: Tides\n1 B\n\nfile: c.pdf\npages: 2\ngroup: Reefs\n\nfile: d.pdf\npages: 2\ngroup: Reefs\n`;

  it('is a line of its own in the block of a PDF, written and read', () => {
    const text = formatSections({ files: [
      { file: 'a.pdf', pages: 2, group: 'Tides', separately: true, items: [] },
      { file: 'b.pdf', pages: 2, group: 'Tides', separately: false, items: [] },
    ] });
    expect(text).toBe('sectile: 1\n\nfile: a.pdf\npages: 2\ngroup: Tides\nshown: separately\n\nfile: b.pdf\npages: 2\ngroup: Tides\n');
    expect(parseSections(text).files.map((block) => block.shown)).toEqual(['separately', undefined]);
  });

  it('says so for its group alone, and a group says nothing where no block does', () => {
    const names = ['a.pdf', 'b.pdf', 'c.pdf', 'd.pdf'];
    expect(lecturesOfSections(parseSections(file('shown: separately')), names).map(({ title, apart }) => [title, apart])).toEqual([['Tides', true], ['Reefs', false]]);
    expect(lecturesOfSections(parseSections(file('')), names).map(({ apart }) => apart)).toEqual([false, false]);
    // Without `group:` all PDFs are one group, and any block speaks for it.
    const one = 'sectile: 1\n\nfile: a.pdf\npages: 2\n\nfile: b.pdf\npages: 2\nshown: separately\n';
    expect(lecturesOfSections(parseSections(one), names).map(({ key, apart }) => [key, apart])).toEqual([['sections', true]]);
  });

  it('is skipped where it says a word of a later version, and before the first PDF', () => {
    expect(parseSections(file('shown: stacked')).files[0].shown).toBeUndefined();
    expect(parseSections(file('shown: stacked')).files[0].lines).toHaveLength(1);
    expect(parseSections('sectile: 1\nshown: separately\n\nfile: a.pdf\npages: 2\n').files[0].shown).toBeUndefined();
  });

  it('leaves a file of today as it is: no such line is written for a group shown as one', () => {
    expect(formatSections({ files: [{ file: 'a.pdf', pages: 2, items: [] }] })).toBe('sectile: 1\n\nfile: a.pdf\npages: 2\n');
  });
});
