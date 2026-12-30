// Text from a PDF, a file name or a reader's file may hold very long runs of one character.
// The patterns that read it take time in step with its length, and read what the simpler
// patterns before them read, which took time that grows with its square.
import { describe, expect, it } from 'vitest';
import { renameFiles } from '../../bin/sectile.mjs';
import { groupTitle, titleLike, titleOfNames, type TitledPdf } from '../../src/core/grouptitle.js';
import { nameParts } from '../../src/core/names.js';
import { parsePages } from '../../src/core/pagetags.js';
import { parseSections, readAnswer } from '../../src/core/sections.js';
import { readTagAnswer } from '../../src/core/tagprompt.js';
import { choiceTexts, namesAmong } from '../../web/collection.js';

/** Texts of up to `most` of the pieces, the same ones in every run. */
function generated(pieces: readonly string[], most = 12, count = 3000): string[] {
  let seed = 1;
  const next = (below: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % below;
  };
  return Array.from({ length: count }, () => Array.from({ length: next(most + 1) }, () => pieces[next(pieces.length)]).join(''));
}

const tidy = (text: string) => text.replace(/\s+/g, ' ').trim();
const pdfs = (text: string): TitledPdf[] => [1, 2].map((n) => ({ name: `${n}.pdf`, metaTitle: null, firstTitle: null, lines: [{ text, size: 0.1 }] }));

describe('the patterns that are linear read as those before', () => {
  it('a name in quotation marks', () => {
    const before = /(?:vorlesung|lecture|course|kurs|modul|module|seminar|class)\s*[:–-]?\s*[„“"«‚'»]\s*([^„“”"«»‚']{3,80}?)\s*[“”"»«']/i;
    const pieces = ['Kurs', 'module', 'class', ' ', ' ', '\n', ':', '-', '–', '„', '“', '"', "'", '»', '‚', '”', 'Bee', 'a', 'x'.repeat(40), 'y'.repeat(38)];
    for (const text of generated(pieces, 14, 20000)) {
      const found = before.exec(text)?.[1];
      const expected = found !== undefined && titleLike(found) ? found : titleLike(text) ? text : null;
      expect(groupTitle(pdfs(text))?.title ?? null, JSON.stringify(text)).toBe(expected === null ? null : tidy(expected));
    }
  });

  it('a word for a part at the end of file names', () => {
    const before = /(?:^|[\s_.-]+)(chapter|kapitel|kap|teil|part|unit|week|woche|vl|lecture|vorlesung|session|lektion|lesson|folien|slides|foliensatz)$/i;
    for (const text of generated(['Botany', 'a', 'Part', 'kap', 'kapitel', 'vl', ' ', '\t', '_', '.', '-', '\n'])) {
      const title = tidy(text.replace(before, ''));
      expect(titleOfNames(text), JSON.stringify(text)).toBe((title.match(/\p{L}/gu) ?? []).length >= 2 ? title : null);
    }
  });

  it('the words added to a title', () => {
    const before = /^(.*?)(?:^|\s)\|\s+(.+)$/;
    for (const text of generated(['a', 'b', '|', '|', ' ', ' ', '\t', '\n', '\r', '\u2028', '\u00a0'], 14, 20000)) {
      const [, printed, added] = before.exec(text.trim()) ?? [];
      const expected = added === undefined ? { printed: text.trim(), added: '' } : { printed: printed.trim(), added: added.trim() };
      expect(nameParts(text), JSON.stringify(text)).toEqual(expected);
    }
  });

  it('page numbers and ranges', () => {
    for (const text of generated(['1', '2', '31', ' ', ' ', '\n', ',', ';', '-', '–', '—', 'a'])) {
      expect(parsePages(text), JSON.stringify(text)).toEqual(parsePages(text.replace(/\s*[-–—]\s*/g, '-')));
    }
  });

  it('an entry of a sections file', () => {
    const before = /^([ \t]*)(?:[-*•][ \t]+)?(\d+)[.:)]?(?:[ \t]+(.*))?$/;
    for (const text of generated(['1', '23', ' ', ' ', '\t', '-', '•', '.', ')', 'a', '\u2028'])) {
      const [, space, page, title = ''] = before.exec(text) ?? [];
      const expected = page === undefined ? [] : [{ line: 1, indent: space.replaceAll('\t', '  ').length, page: Number(page), title: title.trim() }];
      expect(parseSections(text).files[0]?.lines ?? [], JSON.stringify(text)).toEqual(expected);
    }
  });

  it('the code blocks an answer leaves open', () => {
    const open = (text: string) => (text.match(/^\s*```/gm) ?? []).length % 2 === 1;
    const said = ({ warnings }: { warnings: string[] }) => warnings.some((warning) => warning.startsWith('The answer ends inside'));
    for (const rest of generated(['```', '```', '`', ' ', '\t', '\n', '\n', '\r', '\u2028', 'a'])) {
      const sections = `\`\`\`\n1 a\n\`\`\`\n${rest}`;
      const tags = `\`\`\`\nsectile: 1\ntag a: 1\n\`\`\`\n${rest}`;
      // An answer without a line to read says nothing of its code block.
      if (parseSections(sections).files.length > 0) expect(said(readAnswer(sections, [])), JSON.stringify(rest)).toBe(open(sections));
      if (parseSections(tags).files.some((block) => block.tags)) expect(said(readTagAnswer(tags, [])), JSON.stringify(rest)).toBe(open(tags));
    }
  });

  it('the file a block of a packed sections file names', () => {
    const before = /^(file[ \t]*:[ \t]*)(.*?)[ \t]*$/gim;
    const renamed = new Map([['a.pdf', 'deck.pdf']]);
    for (const text of generated(['file', 'File', ':', 'a.pdf', 'b', ' ', ' ', '\t', '\n', '\r', '\u2028', '\u00a0'], 14, 20000)) {
      const expected = text.replace(before, (_line, key: string, name: string) => `${key}${renamed.get(name.toLowerCase()) ?? name}`);
      expect(renameFiles(text, renamed), JSON.stringify(text)).toBe(expected);
    }
  });

  it('separators in file names', () => {
    expect(namesAmong(['My__course..-_one', 'My__course..-_two'])).toEqual({ title: 'My course', titles: ['one', 'two'] });
    expect(namesAmong(['a__b c', 'a__b d'])).toEqual({ title: 'a b', titles: ['c', 'd'] });
    const choices = ['Spring  term.._week1', 'Spring  term.._week2'].map((label) => ({ label, name: label, shelf: 's' }));
    expect(choiceTexts(choices)).toEqual(['…week1', '…week2']);
  });
});

describe('a line of 100,000 characters is read at once', () => {
  const long = 100_000;
  const run = (piece: string) => piece.repeat(Math.ceil(long / piece.length));
  const cases: [string, () => unknown][] = [
    ['space after "Kurs"', () => groupTitle(pdfs(`Kurs${run(' ')}x`))],
    ['space after a quotation mark', () => groupTitle(pdfs(`Kurs „${run(' ')}x`))],
    ['many quotations', () => groupTitle(pdfs(run('Kurs „a“ ')))],
    ['tabs before a last word', () => titleOfNames(`a${run('\t')}b`)],
    ['space after a bar', () => nameParts(`| ${run(' ')}x\ny`)],
    ['many bars', () => nameParts(`${run('| ')}x\ny`)],
    ['space between page numbers', () => parsePages(`1${run(' ')}2`)],
    ['space in an entry', () => parseSections(`1 ${run(' ')}x\u2028y`)],
    ['empty lines in an answer', () => readAnswer(`1 a\n${run('\n')}x`, [])],
    ['empty lines in an answer with tags', () => readTagAnswer(`tag a: 1\n${run('\n')}x`, [])],
    ['space in the file line of a sections file', () => renameFiles(`file: a${run(' ')}b`, new Map())],
    ['a file line of space alone', () => renameFiles(`file:${run(' ')}`, new Map())],
    ['a long name in a list', () => choiceTexts([1, 2].map((n) => ({ label: `${run('a')} ${n}`, name: `${n}`, shelf: 's' })))],
    ['a long word in a file name', () => namesAmong([run('a'), 'b'])],
    ['separators within a file name', () => namesAmong([`a${run('_')}b c`, `a${run('_')}b d`])],
  ];
  // Each takes a few milliseconds; with time that grows with the square it takes seconds. The
  // bound lies between, far enough from both for a busy machine.
  it.each(cases)('%s', (_name, read) => {
    const start = performance.now();
    read();
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
