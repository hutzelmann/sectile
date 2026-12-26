import { describe, expect, it } from 'vitest';
import { buildDeckModel, buildModel, type RawDocument } from '../../src/core/model.js';
import {
  addTag, dropTag, formatPages, mergeTags, nameProblem, normalTags, offerTags, parsePages, removeTag, renameTag, tagKey, tagLines, tagName,
  tagsOfLines, tagStates, type PageTag,
} from '../../src/core/pagetags.js';
import { formatSections, parseSections } from '../../src/core/sections.js';
import { rawFixture } from './helpers.js';

const EXAMPLE: PageTag = { name: 'Example', pages: [3, 8, 9, 10] };
const EXERCISE: PageTag = { name: 'Exercise', pages: [14] };

describe('the name and the key of a tag', () => {
  it('keeps a name on one line, without #, colon and quote', () => {
    expect(tagName('  #Worked   example ')).toBe('Worked example');
    expect(tagName('to do: later')).toBe('to do later');
    expect(tagName('"quoted"')).toBe('quoted');
    expect(tagName(' # ')).toBe('');
  });

  it('cuts a long name', () => {
    expect(tagName('x'.repeat(60))).toHaveLength(40);
  });

  it('makes the key lower case, with a hyphen for a space', () => {
    expect(tagKey('Worked example')).toBe('worked-example');
    expect(tagKey('Übung')).toBe('übung');
    expect(tagKey('#Exam')).toBe('exam');
  });

  it('says why a name is none', () => {
    expect(nameProblem(' ')).toBe('A tag needs a name.');
    expect(nameProblem('Example', ['example'])).toBe('There is a tag “Example” already.');
    expect(nameProblem('Example', ['exercise'])).toBeNull();
  });
});

describe('page numbers of a tag', () => {
  it('writes positions from 1, with a range for three or more in a row', () => {
    expect(formatPages([3, 8, 9, 10, 14, 15])).toBe('4, 9-11, 15, 16');
    expect(formatPages([2, 0, 1, 1])).toBe('1-3');
    expect(formatPages([])).toBe('');
  });

  it('reads numbers and ranges, however they are separated', () => {
    expect(parsePages('4, 9-11, 23')).toEqual([3, 8, 9, 10, 22]);
    expect(parsePages('4 9 – 11;23')).toEqual([3, 8, 9, 10, 22]);
    expect(parsePages('11-9, 9')).toEqual([8, 9, 10]);
    expect(parsePages('')).toEqual([]);
  });

  it('reads nothing where something else stands', () => {
    expect(parsePages('4, nine')).toBeNull();
    expect(parsePages('4.5')).toBeNull();
    expect(parsePages('1-100000000')).toBeNull();
  });

  it('gives back what it wrote', () => {
    const pages = [0, 1, 2, 5, 7, 8, 30, 31, 32, 33];
    expect(parsePages(formatPages(pages))).toEqual(pages);
  });
});

describe('tags in a sections file', () => {
  const text = 'sectile: 1\n\nfile: a.pdf\npages: 30\ntag Example: 4, 9-11\ntag: Worked example: 2\ntag Exam 2024: 7\n1 One\n  2 Two\n';

  it('reads a line per tag, with or without a colon after the word', () => {
    const [block] = parseSections(text).files;
    expect(block.tags).toEqual([
      { line: 5, name: 'Example', pages: [4, 9, 10, 11] },
      { line: 6, name: 'Worked example', pages: [2] },
      { line: 7, name: 'Exam 2024', pages: [7] },
    ]);
    expect(block.lines).toHaveLength(2);
  });

  it('leaves a block without tags as it was', () => {
    expect(parseSections('file: a.pdf\n1 One\n').files[0]).toEqual({ file: 'a.pdf', pages: null, title: null, lines: [{ line: 2, indent: 0, page: 1, title: 'One' }] });
  });

  it('skips a line that names no pages, and words that only begin like the key', () => {
    const file = parseSections('file: a.pdf\ntag Example\ntag Example: soon\ntagged: 4\nTags are words: 3 of them\n1 One\n');
    expect(file.files[0].tags).toBeUndefined();
    expect(file.files[0].lines).toHaveLength(1);
  });

  it('gives each PDF its own tags', () => {
    const file = parseSections('file: a.pdf\ntag Example: 1\n\nfile: b.pdf\ntag Example: 2\ntag Exercise: 3\n');
    expect(file.files.map((block) => block.tags?.map((tag) => tag.name))).toEqual([['Example'], ['Example', 'Exercise']]);
  });

  it('keeps a tag of a PDF without sections', () => {
    const written = formatSections({ files: [{ file: 'a.pdf', pages: 30, tags: [EXAMPLE, EXERCISE], items: [] }] });
    expect(written).toBe('sectile: 1\n\nfile: a.pdf\npages: 30\ntag Example: 4, 9-11\ntag Exercise: 15\n');
    expect(tagsOfLines(parseSections(written).files[0].tags!, 30).tags).toEqual([EXAMPLE, EXERCISE]);
  });

  it('writes the tags after the header lines and before the entries', () => {
    const written = formatSections({ files: [{ file: 'a.pdf', pages: 30, kind: 'lecture', tags: [EXERCISE], items: [{ title: 'One', page: 0, children: [{ title: 'Two', page: 1, children: [] }] }] }] });
    expect(written.split('\n').slice(2, 7)).toEqual(['file: a.pdf', 'pages: 30', 'kind: lecture', 'tag Exercise: 15', '1 One']);
  });

  it('writes a file without tags as before', () => {
    expect(formatSections({ files: [{ file: 'a.pdf', pages: 2, items: [] }] })).toBe('sectile: 1\n\nfile: a.pdf\npages: 2\n');
  });

  it('names a page the PDF does not have, and keeps the others', () => {
    const { tags, problems } = tagsOfLines([{ line: 5, name: 'Example', pages: [4, 31] }, { line: 6, name: 'Exercise', pages: [0] }], 30);
    expect(tags).toEqual([{ name: 'Example', pages: [3] }]);
    expect(problems.map((problem) => problem.message)).toEqual([
      'Line 5: the tag “Example” names page 31, but the PDF has 30 pages.',
      'Line 6: the tag “Exercise” names page 0, but the PDF has 30 pages.',
    ]);
  });

  it('writes lines that it reads', () => {
    expect(tagLines([EXAMPLE, { name: 'Empty', pages: [] }])).toEqual(['tag Example: 4, 9-11']);
  });
});

describe('changing tags', () => {
  const tags = [EXAMPLE, EXERCISE];

  it('adds pages to a tag, and makes one where there is none', () => {
    expect(addTag(tags, 'example', [1, 3])).toEqual([{ name: 'Example', pages: [1, 3, 8, 9, 10] }, EXERCISE]);
    expect(addTag(tags, 'Summary', [20])).toEqual([...tags, { name: 'Summary', pages: [20] }]);
    expect(addTag(tags, ' ', [20])).toEqual(tags);
  });

  it('takes pages away, and the tag with its last page', () => {
    expect(removeTag(tags, 'example', [8, 9])).toEqual([{ name: 'Example', pages: [3, 10] }, EXERCISE]);
    expect(removeTag(tags, 'exercise', [14])).toEqual([EXAMPLE]);
    expect(removeTag(tags, 'summary', [14])).toEqual(tags);
  });

  it('takes a tag away from all pages', () => {
    expect(dropTag(tags, 'example')).toEqual([EXERCISE]);
  });

  it('renames in place', () => {
    expect(renameTag(tags, 'example', 'Worked example')).toEqual([{ name: 'Worked example', pages: [3, 8, 9, 10] }, EXERCISE]);
    expect(renameTag(tags, 'example', '  ')).toEqual(tags);
  });

  it('makes one tag of two when a name is taken', () => {
    expect(renameTag(tags, 'exercise', 'Example')).toEqual([{ name: 'Example', pages: [3, 8, 9, 10, 14] }]);
  });

  it('merges without taking away', () => {
    expect(mergeTags(tags, [{ name: 'EXAMPLE', pages: [3, 4] }, { name: 'Proof', pages: [6] }])).toEqual([
      { name: 'Example', pages: [3, 4, 8, 9, 10] }, EXERCISE, { name: 'Proof', pages: [6] },
    ]);
  });

  it('never changes what it is given', () => {
    const before = JSON.stringify(tags);
    addTag(tags, 'Example', [1]);
    removeTag(tags, 'example', [3]);
    renameTag(tags, 'exercise', 'Example');
    expect(JSON.stringify(tags)).toBe(before);
  });

  it('keeps one tag per key and no tag without a page', () => {
    expect(normalTags([{ name: 'A', pages: [2, 1, 2] }, { name: 'a', pages: [5] }, { name: 'B', pages: [] }])).toEqual([{ name: 'A', pages: [1, 2, 5] }]);
  });

  it('says what a selection carries', () => {
    expect([...tagStates(tags, [8, 9])]).toEqual([['example', 'all'], ['exercise', 'none']]);
    expect([...tagStates(tags, [8, 14])]).toEqual([['example', 'some'], ['exercise', 'some']]);
  });
});

describe('tags of pages in the model', () => {
  const plain = (pageTags: PageTag[], extra: Partial<RawDocument> = {}): RawDocument => ({ numPages: 4, labels: null, outline: [], title: null, pageTags, ...extra });

  it('tags the pages of a PDF without headings and without page labels', () => {
    const model = buildModel(plain([{ name: 'Example', pages: [1, 3] }]));
    expect(model.tags).toEqual([{ key: 'example', label: 'Example', axis: null, description: null }]);
    expect(model.frames.map((frame) => frame.tags)).toEqual([[], ['example'], [], ['example']]);
  });

  it('tags a slide where one of its pages is named', () => {
    const model = buildModel(plain([{ name: 'Example', pages: [2] }], { labels: ['1', '2', '2', '3'] }));
    expect(model.frames.map((frame) => frame.tags)).toEqual([[], ['example'], []]);
  });

  it('adds to the tags the PDF brings, under the name the PDF gives', async () => {
    const raw = await rawFixture('tags.pdf');
    const own = buildModel(raw);
    const exam = own.frames.filter((frame) => frame.tags.includes('exam')).map((frame) => frame.index);
    const model = buildModel({ ...raw, pageTags: [{ name: 'EXAM', pages: [0] }, { name: 'Mine', pages: [0, 1] }] });
    expect(model.tags.map((tag) => tag.label)).toEqual([...own.tags.map((tag) => tag.label), 'Mine']);
    expect(model.frames.filter((frame) => frame.tags.includes('exam')).map((frame) => frame.index)).toEqual([0, ...exam]);
    expect(model.frames[0].tags).toEqual(['exam', 'mine']);
  });

  it('is one tag across the PDFs of an overview', () => {
    const model = buildDeckModel([
      { raw: plain([{ name: 'Example', pages: [0] }]), settings: {}, key: 'a', title: null },
      { raw: plain([{ name: 'Exercise', pages: [1] }, { name: 'example', pages: [3] }]), settings: {}, key: 'b', title: null },
    ], { title: null });
    expect(model.tags.map((tag) => tag.label)).toEqual(['Example', 'Exercise']);
    expect(model.frames.map((frame) => frame.tags.join(' '))).toEqual(['example', '', '', '', '', 'exercise', '', 'example']);
  });

  it('leaves a PDF without such tags as it is', () => {
    expect(buildModel(plain([])).tags).toEqual([]);
    expect(buildModel(plain([{ name: 'Example', pages: [9] }])).tags).toEqual([]);
  });
});

describe('what the tag field offers for what is typed', () => {
  const tag = (label: string) => ({ key: label.toLowerCase().replaceAll(' ', '-'), label });
  const tags = ['Worked example', 'Exercise', 'Example', 'Proof'].map(tag);
  const labels = (typed: string) => offerTags(tags, typed).matches.map((each) => each.label);

  it('puts the tags in use first and the new name last', () => {
    expect(offerTags(tags, 'ex')).toEqual({ matches: [tag('Exercise'), tag('Example'), tag('Worked example')], add: 'ex' });
  });

  it('puts the tag of that very name first, in whatever capitals, and offers no new one', () => {
    expect(offerTags(tags, 'EXAMPLE')).toEqual({ matches: [tag('Example'), tag('Worked example')], add: null });
    expect(offerTags(tags, ' #example ').add).toBeNull();
  });

  it('offers the new name alone where nothing matches', () => {
    expect(offerTags(tags, 'Summary')).toEqual({ matches: [], add: 'Summary' });
  });

  it('lists all tags and offers nothing while nothing is typed', () => {
    expect(offerTags(tags, '  ')).toEqual({ matches: tags, add: null });
  });

  it('finds a name by a word inside it and by its key', () => {
    expect(labels('example')).toEqual(['Example', 'Worked example']);
    expect(labels('worked-ex')).toEqual(['Worked example']);
  });
});
