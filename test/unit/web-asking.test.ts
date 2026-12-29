import { describe, expect, it } from 'vitest';
import { parseSections, readAnswer } from '../../src/core/sections.js';
import { ASK_WORDS, askFor, groupsPrompt } from '../../web/asking.js';

describe('what the list asks an assistant for', () => {
  // pdfs asked about, how many lack a table of contents, one group holds all, groups in the list, an answer said all stand alone.
  const table: [string, Parameters<typeof askFor>[0], ReturnType<typeof askFor>][] = [
    ['some lack one, no group', { pdfs: 4, lacking: 2, one: false, groups: 0, alone: false }, 'both'],
    ['some lack one, groups that do not hold all', { pdfs: 4, lacking: 1, one: false, groups: 2, alone: false }, 'both'],
    ['some lack one, though an answer said all stand alone', { pdfs: 4, lacking: 4, one: false, groups: 0, alone: true }, 'both'],
    ['some lack one, all in one group', { pdfs: 4, lacking: 2, one: true, groups: 1, alone: false }, 'sections'],
    ['one PDF that lacks one', { pdfs: 1, lacking: 1, one: false, groups: 0, alone: false }, 'sections'],
    ['none lacks one, no group', { pdfs: 4, lacking: 0, one: false, groups: 0, alone: false }, 'groups'],
    ['none lacks one, two PDFs, no group', { pdfs: 2, lacking: 0, one: false, groups: 0, alone: false }, 'groups'],
    ['none lacks one, a group of some', { pdfs: 4, lacking: 0, one: false, groups: 1, alone: false }, null],
    ['none lacks one, one group of all', { pdfs: 4, lacking: 0, one: true, groups: 1, alone: false }, null],
    ['none lacks one, an answer said all stand alone', { pdfs: 4, lacking: 0, one: false, groups: 0, alone: true }, null],
    ['one PDF that has one', { pdfs: 1, lacking: 0, one: false, groups: 0, alone: false }, null],
    ['no PDF', { pdfs: 0, lacking: 0, one: false, groups: 0, alone: false }, null],
  ];
  it.each(table)('%s', (_, list, asked) => {
    expect(askFor(list)).toBe(asked);
  });

  it('has words for the button in each case, and all speak of what is added', () => {
    expect(ASK_WORDS).toEqual({ both: 'Add groups and sections with AI', sections: 'Add sections with AI', groups: 'Add groups with AI' });
  });
});

describe('the prompt that asks for groups alone', () => {
  const pdfs = [
    { name: 'tides-1.pdf', pages: 12, title: 'Tides', words: 'Tides  and   currents of the coast' },
    { name: 'tides-2.pdf', pages: 9, title: null, words: 'x'.repeat(100) + ' ' + 'y'.repeat(100) },
    { name: 'exam.pdf', pages: 6, title: 'Exam', words: 'Exam' },
    { name: 'scan.pdf', pages: 3 },
  ];
  const prompt = groupsPrompt(pdfs);

  it('carries what is known of each PDF, so that none needs to be attached', () => {
    expect(prompt).toContain('I have 4 PDFs.');
    expect(prompt).toContain('You do not get the PDFs');
    expect(prompt).toContain('file: tides-1.pdf\npages: 12\nits title: Tides\nits first page begins: Tides and currents of the coast\n');
    // Long words are cut at a word, and what repeats the title is not said twice.
    expect(prompt).toContain(`file: tides-2.pdf\npages: 9\nits first page begins: ${'x'.repeat(100)}\n`);
    expect(prompt).toContain('file: exam.pdf\npages: 6\nits title: Exam\n\nfile: scan.pdf\npages: 3\n\n');
  });

  it('asks for names and groups and for nothing of sections', () => {
    expect(prompt).toContain('file: scan.pdf\npages: 3\ntitle: …\ngroup: …');
    expect(prompt).toContain('"group: -"');
    expect(prompt).toContain('no chapters, no sections, no page numbers');
    expect(prompt).not.toMatch(/table of contents|Attach/);
  });

  it('is answered by a text the page reads: header lines alone, with groups', () => {
    const answer = '```\nsectile: 1\n\nfile: tides-1.pdf\npages: 12\ntitle: Part 1\ngroup: Tides\n\nfile: tides-2.pdf\npages: 9\ntitle: Part 2\ngroup: Tides\n\nfile: exam.pdf\npages: 6\ngroup: -\n\nfile: scan.pdf\npages: 3\ngroup: -\n```\n';
    const read = readAnswer(answer, pdfs.map(({ name, pages }) => ({ name, pages, sectioned: true })));
    expect(read.problems).toEqual([]);
    expect(read.fits).toEqual([]);
    expect(parseSections(answer).files.map((block) => block.group)).toEqual(['Tides', 'Tides', '', '']);
  });
});
