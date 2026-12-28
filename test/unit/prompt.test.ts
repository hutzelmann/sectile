import { describe, expect, it } from 'vitest';
import { pdfFacts, type PdfFacts } from '../../src/core/features.js';
import { buildModel } from '../../src/core/model.js';
import { askSends, carried, carryLines, sectionsPrompt } from '../../src/core/prompt.js';
import { outlineOf, parseSections } from '../../src/core/sections.js';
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
    // A number is kept wherever it is printed: no PDF and no level decides for another.
    expect(prompt).not.toContain('or on none');
  });

  it('asks a PDF that has its sections for its header lines only', () => {
    const prompt = sectionsPrompt([lecture[0], { ...lecture[1], sectioned: true }]);
    expect(prompt).toMatch(/^os-2-storage\.pdf: 52 .*; it has its sections: give its header lines only, no entries$/m);
    expect(prompt).not.toMatch(/^os-1-networks\.pdf: .*it has its sections/m);
  });

  it('says that all PDFs are attached where some are asked for their names only', () => {
    expect(askSends(true, 4)).toBe('Attach the 4 PDFs there too. They are sent to the assistant and may leave your device.');
    expect(askSends(true, 4, true)).toBe('Attach the 4 PDFs there too, also those that have sections: the assistant says what each is called. They are sent to the assistant and may leave your device.');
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
    expect(carried('titles', lines, true)).toBe('The prompt contains the titles of 36 pages, read from the pages.');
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
      .toBe('The prompt contains the titles of 62 pages (1 860 characters).');
    expect(carried('text', ['1 abc'])).toBe('The prompt contains the first words of 1 page (3 characters).');
  });
});

describe('the prompt keeps the numbers a PDF prints', () => {
  const one = [{ name: 'talk.pdf', facts: { pages: 30, slides: 30, bookmarks: 0 } }];
  const three = [...one, { name: 'more.pdf', facts: { pages: 40 } }, { name: 'sheet.pdf', facts: { pages: 2 } }];
  const withLines = one.map((pdf) => ({ ...pdf, lines: ['1 A'] }));
  const variants: [string, string, string][] = [
    ['one PDF', sectionsPrompt(one), 'the PDF prints'],
    ['several PDFs that belong together', sectionsPrompt(three), 'the PDF prints'],
    ['several PDFs of which that is asked', sectionsPrompt(three, { has: 'pdfs', related: 'open' }), 'the PDF prints'],
    ['the titles of the pages', sectionsPrompt(withLines, { has: 'text', carried: 'titles' }), 'the lines show'],
    ['the first words of the pages', sectionsPrompt(withLines, { has: 'text', carried: 'text' }), 'the lines show'],
  ];

  it.each(variants)('asks for them with %s', (_, prompt, printed) => {
    expect(prompt).toContain(`Numbers: where ${printed} a number with a topic (on its divider, in the agenda, in a header line), the heading begins with it as printed there, with the word before it: "Chapter 2.1 Soil", "2.1 Soil".`);
    expect(prompt).toContain('The number does not count among the words, and it stays where only some headings or only one level have one.');
    expect(prompt).toContain('Add no number of your own: a topic printed without one has none.');
    // The rule that made an assistant drop the numbers of the chapters because the sections had none.
    for (const words of ['on every level', 'or on none', 'Numbers only as']) expect(prompt).not.toContain(words);
  });

  it.each(variants)('tells the page number from the number of a chapter with %s', (_, prompt) => {
    expect(prompt).toContain('- a title that begins with a printed number keeps it behind the page number: "12 2.1 Soil" is page 12 with the title "2.1 Soil";');
    // The example numbers one level only, and says that many PDFs print none.
    expect(prompt).toContain('this PDF prints a number on its chapter dividers and none elsewhere, many print none\n');
    expect(prompt).toContain('\n3 Chapter 1 Soil\n  4 Texture and structure\n');
    expect(prompt).toContain('\n  7 Compost\n');
  });

  it.each(variants)('checks them at the end with %s', (_, prompt, printed) => {
    expect(prompt).toContain(`6. Every number that ${printed} with a chapter or section stands in its heading as printed, behind the page number, also where other headings have none; no heading has a number that is not printed.\n`);
  });

  it.each(variants)('asks for the numbers of a text document with %s', (_, prompt) => {
    expect(prompt).toContain('else from the headings in the text, in their words and with the numbers printed there ("2.1 Methods"), and number nothing yourself;');
  });

  it('reads its own example with the numbers in the headings', () => {
    const example = sectionsPrompt(one).split('many print none\n')[1].split('\n\nCheck before you answer')[0];
    const { items } = outlineOf(parseSections(example).files[0], { pages: 48, slides: 48 });
    expect(items.filter((item) => item.children.length > 0).map(({ title, page }) => [page, title])).toEqual([[2, 'Chapter 1 Soil']]);
    expect(items[2].children.map(({ title }) => title)).toEqual(['Texture and structure', 'Compost']);
  });
});

describe('the prompt asks for a title that tells a PDF from the others', () => {
  const pdf = (name: string, pages: number) => ({ name, facts: { pages } });
  const three = [pdf('a.pdf', 30), pdf('b.pdf', 40), pdf('c.pdf', 50)];
  const withLines = three.map((each) => ({ ...each, lines: ['1 A'] }));
  const several: [string, string, string][] = [
    ['PDFs that belong together', sectionsPrompt(three), ''],
    ['PDFs of which that is asked', sectionsPrompt(three, { has: 'pdfs', related: 'open' }), ' or of its group'],
    ['the titles of the pages', sectionsPrompt(withLines, { has: 'text', carried: 'titles' }), ''],
    ['the first words of the pages', sectionsPrompt(withLines, { has: 'text', carried: 'text', related: 'open' }), ' or of its group'],
  ];

  it.each(several)('names its own part, from a later page where the first names the whole, with %s', (_, prompt, group) => {
    expect(prompt).toContain('- "title:" is the name of this PDF\'s own part: it tells the PDF from the others and reads like theirs ("Chapter 0: Start" beside "Chapter 1: Soil").');
    expect(prompt).toContain('Take the words of its first page, or, where that page names only the whole, of the next page or divider that names this part.');
    expect(prompt).toContain(`No PDF has the title of the whole${group} if it shows a name of its own.`);
    // Nothing is invented for a PDF that has no name of its own.
    expect(prompt).toContain('Leave out "title:" or "kind:" where the PDF does not tell');
    expect(prompt).not.toContain('in the words of its first page');
  });

  it.each(several)('checks the titles at the end with %s', (_, prompt, group) => {
    expect(prompt).toContain(`7. No two PDFs have the same "title:", and none has the title of the whole${group} while a page of it names its own part.\nFix what fails and check again.`);
  });

  it.each([...several, ['one PDF', sectionsPrompt([three[0]]), ''] as [string, string, string]])('makes no heading of a title page of the whole with %s', (_, prompt) => {
    expect(prompt).toContain('6. Slides before the first chapter (a title slide, also one that names a whole course or book, an agenda) and after the last one (questions, literature, thanks) have their entries on level 1, outside the chapters: none of them is a heading.');
  });

  it.each([...several, ['one PDF', sectionsPrompt([three[0]]), ''] as [string, string, string]])('gives a heading the page of its divider with %s', (_, prompt) => {
    expect(prompt).toContain("gets no entry of its own; the heading stands for it and has the divider's page, not the next one.");
  });

  it('asks one PDF alone for no title, and checks none', () => {
    const prompt = sectionsPrompt([three[0]]);
    for (const words of ['"title:"', 'own part', '7. No two PDFs']) expect(prompt).not.toContain(words);
  });
});

