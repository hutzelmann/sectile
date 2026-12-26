import { describe, expect, it } from 'vitest';
import { sectionsPrompt } from '../../src/core/prompt.js';
import { readTagAnswer, tagAnswerSummary, tagsPrompt, wantedTags } from '../../src/core/tagprompt.js';

const TALK = { name: 'talk.pdf', facts: { pages: 36 }, chapters: ['Networks', 'Rigging', 'Names'] };
const PDF = { name: 'talk.pdf', pages: 36, headings: ['Networks', 'Rigging', 'Names'] };
const answer = (...lines: string[]) => ['```', 'sectile: 1', '', 'file: talk.pdf', 'pages: 36', ...lines, '```', 'I went by the word "Example".'].join('\n');

describe('the prompt for tags', () => {
  it('is this for one PDF whose tags the assistant proposes', () => {
    expect(tagsPrompt([TALK])).toMatchSnapshot();
  });

  it('is this for tags the reader names, from the first words of the pages', () => {
    expect(tagsPrompt([{ ...TALK, facts: { pages: 3 }, lines: ['1 Networks', '2 Example: a route', '3 Exercise'] }], { has: 'text', wanted: ['Example', 'exercise'] })).toMatchSnapshot();
  });

  it('asks for the tags named and no others', () => {
    const prompt = tagsPrompt([TALK], { has: 'pdfs', wanted: ['Example', ' #exercise ', 'example'] });
    expect(prompt).toContain('Use these tags and no others: "Example", "exercise".');
    expect(prompt).toContain('Name the tags I asked for that you did not find.');
    expect(prompt).not.toContain('Propose the tags yourself');
  });

  it('lets the assistant propose a few, or none', () => {
    const prompt = tagsPrompt([TALK]);
    expect(prompt).toContain('Propose the tags yourself: 2 to 6');
    expect(prompt).toContain('no tags is a good answer');
  });

  it('says what a tag may not claim', () => {
    const prompt = tagsPrompt([TALK]);
    expect(prompt).toContain('A kind of page, not a topic.');
    expect(prompt).toContain('whether it matters for an exam');
    expect(prompt).toContain('at most half of all pages');
  });

  it('names the PDF, its pages, its chapters and the tags in use', () => {
    const prompt = tagsPrompt([TALK], { has: 'pdfs', inUse: ['Proof'] });
    expect(prompt).toContain('talk.pdf: 36 pages; its chapters: Networks; Rigging; Names\n');
    expect(prompt).toContain('file: talk.pdf\npages: 36');
    expect(prompt).toContain('The PDF has these tags already: "Proof".');
  });

  it('asks for one name across several PDFs', () => {
    const prompt = tagsPrompt([TALK, { name: 'sheet.pdf', facts: { pages: 4 } }]);
    expect(prompt).toContain('2 PDFs that belong together');
    expect(prompt).toContain('A kind has one name in all PDFs.');
    expect(prompt).toContain('file: talk.pdf\npages: 36\n\nfile: sheet.pdf\npages: 4');
  });

  it('carries the lines of the pages only when the assistant gets no PDF', () => {
    expect(tagsPrompt([TALK])).not.toContain('The pages\n');
    expect(tagsPrompt([{ ...TALK, lines: ['1 Networks'] }], { has: 'text' })).toContain('The pages\n1 Networks\n');
  });

  it('leaves the prompt for sections alone', () => {
    const sections = sectionsPrompt([{ name: 'talk.pdf', facts: { pages: 36 } }]);
    expect(sections).not.toMatch(/\btags?\b/i);
  });

  it('reads the names the reader typed', () => {
    expect(wantedTags('example, Exercise;\n#proof, , example')).toEqual(['example', 'Exercise', 'proof']);
    expect(wantedTags('  ')).toEqual([]);
  });
});

describe('reading an answer with tags', () => {
  it('takes the tags of the code block, by position from 0', () => {
    const read = readTagAnswer(answer('tag example: 4, 9-11', 'tag exercise: 15, 30'), [PDF]);
    expect(read.problems).toEqual([]);
    expect(read.warnings).toEqual([]);
    expect(read.fits).toEqual([{ name: 'talk.pdf', tags: [{ name: 'example', pages: [3, 8, 9, 10] }, { name: 'exercise', pages: [14, 29] }] }]);
    expect(tagAnswerSummary(read)).toBe('2 tags on 6 pages: example 4, exercise 2');
  });

  it('says so where the answer names another PDF and is taken all the same', () => {
    const read = readTagAnswer(answer('tag example: 4').replace('talk.pdf', 'other.pdf'), [PDF]);
    expect(read.fits).toHaveLength(1);
    expect(read.warnings).toEqual(['The answer names other.pdf. It is taken for talk.pdf.']);
  });

  it('takes nothing with a page the PDF does not have', () => {
    const read = readTagAnswer(answer('tag example: 4, 40'), [PDF]);
    expect(read.fits).toEqual([]);
    expect(read.problems).toEqual(['Line 6: the tag “example” names page 40, but the PDF has 36 pages.']);
    expect(tagAnswerSummary(read)).toBeNull();
  });

  it('says what a line looks like where there is none', () => {
    expect(readTagAnswer('I found no kinds of pages.', [PDF]).problems).toEqual(['No line of this text is a tag. A line looks like: tag example: 4, 9-11']);
    expect(readTagAnswer(answer('1 Networks', '  2 Layers'), [PDF]).problems).toHaveLength(1);
  });

  it('takes header lines alone as the answer that there are no tags', () => {
    const read = readTagAnswer('```\nsectile: 1\n\nfile: talk.pdf\npages: 36\n```\nNo kind of page comes back.', [PDF]);
    expect(read).toEqual({ fits: [], problems: [], warnings: [], none: true });
    expect(tagAnswerSummary(read)).toBe('The answer gives no tags: the assistant found no kind of page that comes back.');
  });

  it('refuses another page count and a later version', () => {
    expect(readTagAnswer('sectile: 1\nfile: talk.pdf\npages: 30\ntag example: 4\n', [PDF]).problems).toEqual(['These tags were made for 30 pages; this PDF has 36.']);
    expect(readTagAnswer('sectile: 2\nfile: talk.pdf\ntag example: 4\n', [PDF]).problems[0]).toContain('version 2');
  });

  it('warns of a tag on most pages and of one called like a heading', () => {
    const read = readTagAnswer(answer('tag content: 1-30', 'tag Rigging: 12, 13'), [PDF]);
    expect(read.fits[0].tags).toHaveLength(2);
    expect(read.warnings).toEqual(['“content” is on 30 of 36 pages: it will find little.', '“Rigging” is also the name of a heading.']);
  });

  it('warns of an answer that ends inside its code block', () => {
    expect(readTagAnswer('```\nsectile: 1\nfile: talk.pdf\npages: 36\ntag example: 4', [PDF]).warnings).toEqual(['The answer ends inside its code block: it may be cut off.']);
  });

  it('says of several PDFs that the answer names another one: as what is wrong where nothing fits, else as a warning', () => {
    const other = 'sectile: 1\n\nfile: harbour.pdf\npages: 36\ntag example: 4\n';
    const several = [PDF, { name: 'sheet.pdf', pages: 4 }];
    expect(readTagAnswer(other, several).problems).toEqual(['The answer names harbour.pdf: that is none of the PDFs asked about.']);
    const mixed = readTagAnswer(`${other}\nfile: talk.pdf\npages: 36\ntag example: 4\n`, several);
    expect(mixed.fits.map((fit) => fit.name)).toEqual(['talk.pdf']);
    expect(mixed.warnings).toContain('The answer names harbour.pdf: that is none of the PDFs asked about.');
  });

  it('gives each of several PDFs the tags of its block, and none to one that is not named', () => {
    const text = 'sectile: 1\n\nfile: talk.pdf\npages: 36\ntag example: 4\n\nfile: sheet.pdf\npages: 4\ntag example: 2\ntag exercise: 1-4\n';
    const read = readTagAnswer(text, [PDF, { name: 'sheet.pdf', pages: 4 }, { name: 'notes.pdf', pages: 9 }]);
    expect(read.problems).toEqual([]);
    expect(read.fits.map((fit) => [fit.name, fit.tags.length])).toEqual([['talk.pdf', 1], ['sheet.pdf', 2]]);
    expect(tagAnswerSummary(read)).toBe('2 tags on 5 pages of 2 PDFs: example 2, exercise 4');
  });

  it('names the PDF of a problem among several', () => {
    const text = 'file: talk.pdf\npages: 36\ntag example: 4\n\nfile: sheet.pdf\npages: 5\ntag example: 2\n';
    expect(readTagAnswer(text, [PDF, { name: 'sheet.pdf', pages: 4 }]).problems).toEqual(['sheet.pdf: These tags were made for 5 pages; this PDF has 4.']);
  });

  it('takes a block without a name for the one PDF', () => {
    expect(readTagAnswer('tag example: 4, 5\n', [PDF]).fits[0].tags).toEqual([{ name: 'example', pages: [3, 4] }]);
  });
});
