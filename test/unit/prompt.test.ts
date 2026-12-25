import { describe, expect, it } from 'vitest';
import { pdfFacts, type PdfFacts } from '../../src/core/features.js';
import { buildModel } from '../../src/core/model.js';
import { carried, carryLines, sectionsPrompt } from '../../src/core/prompt.js';
import { rawFixture } from './helpers.js';

async function flat() {
  const raw = await rawFixture('flat-deck.pdf');
  return { raw, facts: pdfFacts(raw, buildModel(raw)) };
}

const promptOf = (facts: Partial<PdfFacts> & { pages: number }) => sectionsPrompt([{ name: 'talk.pdf', facts }], { has: 'pdfs' });

describe('the prompt for one PDF', () => {
  it('is this for a flat deck', async () => {
    const { facts } = await flat();
    expect(promptOf(facts)).toMatchSnapshot();
  });

  it('holds the header lines and the last page, and nothing of the content', async () => {
    const { raw, facts } = await flat();
    const prompt = promptOf(facts);
    expect(prompt).toContain('file: talk.pdf\npages: 36');
    expect(prompt).toContain('the last page of talk.pdf is 36');
    expect(prompt).toContain('talk.pdf: 36 pages; 36 bookmarks on one level, one per page\n');
    // The example of the form is invented, and happens to share titles with this deck.
    const [before, rest] = prompt.split('An example of the form');
    const own = before + rest.split('Check before you answer')[1];
    for (const { title } of raw.outline) if (title !== 'Title goes here') expect(own).not.toContain(title);
  });

  it('asks no bookmark titles of a PDF without bookmarks', () => {
    const prompt = promptOf({ pages: 1, slides: 1, bookmarks: 0, labels: 'none' });
    expect(prompt).toContain('talk.pdf: 1 page; no bookmarks\n');
    expect(prompt).toContain('Its title is the heading line of the slide. A slide without a heading line, or where you are in doubt which line that is, gets its page number alone. Slides in a row with the same title');
    expect(prompt).not.toContain("slide's bookmark");
  });

  it('asks for names that say what the slides are about, and tells slides with one title apart', () => {
    const prompt = promptOf({ pages: 30, slides: 30, bookmarks: 0, labels: 'none' });
    expect(prompt).toContain('3. Names of chapters and sections: 2 to 6 words that say what the slides below are about');
    expect(prompt).toContain('The title of the first slide is the name only if it covers them all.');
    expect(prompt).toContain('get, after " | ", two to five words from the slide itself (its text, a caption, the labels of a figure)');
    expect(prompt).toContain('Never write what a slide does not show; in doubt keep the title alone.');
    expect(prompt).toContain('    7 Compost heaps | an open heap\n');
    expect(prompt).toContain('what you added after " | " stands on its slide.');
    for (const words of ['Never make up a title', 'by the first slide title', 'keep it as it is']) expect(prompt).not.toContain(words);
  });

  it('serves a text document as well as slides', () => {
    const prompt = promptOf({ pages: 80, slides: 80, bookmarks: 0, labels: 'none' });
    expect(prompt.startsWith('Find the chapters and sections of a PDF\n')).toBe(true);
    expect(prompt).toContain('It is slides or a text document (a thesis, a report, an exam: pages of running text).');
    expect(prompt).toContain('The structure to make: for slides\n1. Chapters');
    expect(prompt).toContain('The structure to make: for a text document\nList the headings only');
    expect(prompt).toContain('from the printed table of contents where there is one');
    expect(prompt).toContain('In an exam the tasks are the chapters');
    expect(prompt).toContain('go to each heading and take the position of its page');
    for (const words of ['deck', 'lecture']) expect(prompt).not.toContain(words);
  });

  it('speaks of slides where pages are steps', () => {
    const prompt = promptOf({ pages: 41, slides: 38, bookmarks: 0, labels: 'steps' });
    expect(prompt).toContain('41 pages that form 38 slides; no bookmarks; page labels, where pages with the same label are steps of one slide');
    expect(prompt).toContain('A slide of several pages gets one entry, at its first page.');
    expect(prompt).toContain('every slide has exactly one entry');
    expect(prompt).toContain('and not the page label');
  });

  it('names labels without steps, and bookmarks on several levels', () => {
    const prompt = promptOf({ pages: 12, slides: 12, bookmarks: 13, levels: 2, labels: 'plain' });
    expect(prompt).toContain('12 pages; 13 bookmarks on 2 levels; page labels\n');
    expect(prompt).toContain('and not the page label');
    expect(prompt).not.toContain('several pages gets one entry');
  });
});

describe('the prompt for the PDFs of a lecture', () => {
  const lecture = [
    { name: 'os-1-networks.pdf', facts: { pages: 36, slides: 36, bookmarks: 36, levels: 1 } },
    { name: 'os-2-storage.pdf', facts: { pages: 52, slides: 52, bookmarks: 0 } },
    { name: 'os-3-passages.pdf', facts: { pages: 41, slides: 38, bookmarks: 0, labels: 'steps' as const } },
  ];

  it('gives the header lines of each in order, and asks for the titles', () => {
    const prompt = sectionsPrompt(lecture);
    expect(prompt).toContain('The header lines\nfile: os-1-networks.pdf\npages: 36\ntitle: …\nkind: …\n\nfile: os-2-storage.pdf\npages: 52\ntitle: …\nkind: …\n\nfile: os-3-passages.pdf\npages: 41\ntitle: …\nkind: …\n\n');
    expect(prompt).toContain('then a line "title:" with the name of the whole, such as the course or the book');
    expect(prompt).toContain('except that you fill in the lines that end in "…"');
    // What a PDF is, in the words of whoever answers; and they are known to belong together.
    expect(prompt).toContain('"kind:" says what the PDF is in a word or two of your own');
    expect(prompt).not.toContain('group:');
    expect(prompt).toContain('Every PDF starts again at 1.');
    expect(prompt).toContain('I give you 3 PDFs that belong together');
    expect(prompt).toContain('the last page of os-3-passages.pdf is 41');
    expect(prompt).toContain('each PDF has at least 2 chapters');
    // Said only where one of them is that short.
    expect(prompt).not.toContain('needs no chapters');
    expect(sectionsPrompt([...lecture, { name: 'sheet.pdf', facts: { pages: 2 } }])).toContain('a PDF of fewer than 8 pages needs no chapters: where it shows none, give its header lines alone');
    expect(sectionsPrompt([{ name: 'sheet.pdf', facts: { pages: 2 } }])).toContain('if the PDF shows chapters, there are at least 2 chapters');
  });

  it('asks which PDFs belong together where that is not known', () => {
    const prompt = sectionsPrompt(lecture, { has: 'pdfs', related: 'open' });
    expect(prompt).toContain('I give you 3 PDFs: ');
    expect(prompt).not.toContain('3 PDFs that belong together');
    expect(prompt).toContain('file: os-1-networks.pdf\npages: 36\ntitle: …\ngroup: …\nkind: …');
    expect(prompt).toContain('in the same words for all PDFs that belong together; for a PDF that stands alone write "group: -"');
    expect(prompt).toContain('a line "title:" naming the whole; leave it out unless all PDFs belong together');
    // Numbers are kept or left out for each PDF on its own: a numbered thesis beside a deck without numbers.
    expect(prompt).toContain('then on every level of that PDF, or on none.');
  });

  it('asks a PDF that has its sections for its header lines only', () => {
    const prompt = sectionsPrompt([lecture[0], { ...lecture[1], sectioned: true }]);
    expect(prompt).toMatch(/^os-2-storage\.pdf: 52 .*; it has its sections: give its header lines only, no entries$/m);
    expect(prompt).not.toMatch(/^os-1-networks\.pdf: .*it has its sections/m);
  });

  it('says none of this about one PDF', () => {
    const prompt = sectionsPrompt([lecture[0]]);
    for (const words of ['lecture', 'belong together', 'title: …', 'kind:', 'group:', 'Every PDF', 'each PDF']) expect(prompt).not.toContain(words);
  });

  it('knows only the page count of a PDF that was not opened', () => {
    expect(sectionsPrompt([{ name: 'a.pdf', facts: { pages: 7 } }, { name: 'b.pdf', facts: { pages: 1 } }]))
      .toContain('The PDFs\na.pdf: 7 pages\nb.pdf: 1 page\n');
  });
});

describe('the prompt that carries lines of the slides', () => {
  const deck = async () => {
    const raw = await rawFixture('flat-deck.pdf');
    const model = buildModel(raw);
    return { model, facts: pdfFacts(raw, model) };
  };

  it('takes page and title of every slide', async () => {
    const { model, facts } = await deck();
    const lines = carryLines('titles', model);
    expect(lines).toHaveLength(36);
    expect(lines[3]).toBe('4 The layer model');
    const prompt = sectionsPrompt([{ name: 'talk.pdf', facts, lines }], { has: 'text', carried: 'titles' });
    expect(prompt).toContain('You do not get the PDF. At the end of this text is one line for every page, with its page number and its title where it has one.');
    expect(prompt).toContain('use these numbers and no others');
    expect(prompt).toContain('Its title is the one on its line');
    expect(prompt.endsWith(`\n\nThe pages\n${lines.join('\n')}\n`)).toBe(true);
    for (const words of ['attached', 'picture of the page', 'sections.txt', 'printed numbers', 'bookmark. Where']) expect(prompt).not.toContain(words);
  });

  it('adds nothing to titles it cannot see behind, and may add from first words', async () => {
    const { model, facts } = await deck();
    const from = (carried: 'titles' | 'text') =>
      sectionsPrompt([{ name: 'talk.pdf', facts, lines: carryLines(carried, model) }], { has: 'text', carried });
    expect(from('titles')).toContain('Never make up a title. You see the titles alone, so slides in a row may have the same one: keep it as it is.');
    expect(from('titles')).not.toContain('" | "');
    expect(from('text')).toContain('two to five words from the line of that slide');
  });

  it('gives a slide without a title its number alone', async () => {
    const { model, facts } = await deck();
    model.frames[4].title = null;
    const lines = carryLines('titles', model);
    expect(lines).toHaveLength(36);
    expect(lines[4]).toBe('5');
    const prompt = sectionsPrompt([{ name: 'talk.pdf', facts, lines }], { has: 'text' });
    expect(prompt).toContain('A slide whose line holds the number alone, or a placeholder, gets its page number alone.');
    expect(carried('titles', lines)).toContain('the titles of 35 pages');
  });

  it('takes a title read from the slide where a slide has none, and says so', async () => {
    const { model } = await deck();
    model.frames[4].title = null;
    const read = model.frames.map(() => 'Read from the slide');
    const lines = carryLines('titles', model, [], read);
    expect(lines[4]).toBe('5 Read from the slide');
    expect(lines[3]).toBe('4 The layer model');
    expect(carried('titles', lines, true)).toBe('The prompt contains the titles of 36 pages, read from the pages. Whoever gets the prompt gets that text.');
  });

  it('takes the first 160 characters, cut at a word', async () => {
    const { model, facts } = await deck();
    const long = `first\n  ${'word '.repeat(40)}`;
    const lines = carryLines('text', model, [long, '  ', 'x'.repeat(200)]);
    expect(lines[0]).toBe(`1 first ${'word '.repeat(30)}word`);
    expect(lines[0].length - 2).toBeLessThanOrEqual(160);
    expect(lines[1]).toBe('2 (no text)');
    expect(lines[2]).toBe(`3 ${'x'.repeat(160)}`);
    const prompt = sectionsPrompt([{ name: 'talk.pdf', facts, lines }], { has: 'text', carried: 'text' });
    expect(prompt).toContain('with its page number and the first words on it');
    expect(prompt).toContain('You do not get the PDF');
  });

  it('puts the name above the lines of each of several PDFs', () => {
    const pdf = (name: string) => ({ name, facts: { pages: 1 }, lines: ['1 A'] });
    expect(sectionsPrompt([pdf('a.pdf'), pdf('b.pdf')], { has: 'text' })).toMatch(/The pages\na\.pdf\n1 A\n\nb\.pdf\n1 A\n$/);
  });

  it('says what it contains, and how much', () => {
    expect(carried('none')).toBe('The prompt contains the file name and no text of the pages.');
    expect(carried('titles', Array.from({ length: 62 }, (_, i) => `${i + 1} ${'t'.repeat(30)}`)))
      .toBe('The prompt contains the titles of 62 pages (1 860 characters). Whoever gets the prompt gets that text.');
    expect(carried('text', ['1 abc'])).toBe('The prompt contains the first words of 1 page (3 characters). Whoever gets the prompt gets that text.');
  });
});
