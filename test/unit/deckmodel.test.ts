import { describe, expect, it } from 'vitest';
import { buildDeckModel, buildModel, findFrame, frameIn, pageAt, sourcePage, type RawDocument, type RawOutlineItem } from '../../src/core/model.js';

const raw = (labels: string[]): RawDocument => ({ numPages: labels.length, labels, outline: [], title: null });

describe('pages of a deck of one PDF', () => {
  const model = buildModel(raw(['1', '2', '2', '3']));

  it('are the pages of the PDF', () => {
    expect(model.sources).toEqual([{ key: '', title: null, numPages: 4, firstPage: 0 }]);
    expect(pageAt(model, model.frames[1], 1)).toBe(2);
    expect(sourcePage(model, 3)).toEqual({ source: 0, page: 3 });
  });

  it('are found by the key of the PDF and the label', () => {
    expect(frameIn(model, '', '2')).toBe(model.frames[1]);
    expect(frameIn(model, '', '9')).toBeNull();
    expect(frameIn(model, 'other', '2')).toBeNull();
  });
});

const item = (title: string, page: number, children: RawOutlineItem[] = []): RawOutlineItem => ({ title, page, children });
const pdf = (labels: string[], outline: RawOutlineItem[] = [], title: string | null = null): RawDocument =>
  ({ numPages: labels.length, labels, outline, title });

describe('a deck of several PDFs', () => {
  const first = pdf(['1', '2', '3'], [item('Start', 0), item('Layers', 1, [item('Frames', 2)]), item('Piers', 2, [item('Slipways', 2)])], 'First lecture');
  const second = pdf(['1', '2'], [item('Disks', 1, [item('Blocks', 1)]), item('Awnings', 1, [item('Mirrors', 1)])]);
  const model = buildDeckModel([{ raw: first, key: 'a' }, { raw: second, key: 'b', title: 'Storage' }], { title: 'Systems' });
  const headings = model.headings.map((heading) => [heading.title, heading.rank, heading.level, heading.frameIndex]);

  it('counts slides through the deck and keeps pages within their PDF', () => {
    expect(model.frames.map((frame) => [frame.index, frame.source, frame.pages])).toEqual(
      [[0, 0, [0]], [1, 0, [1]], [2, 0, [2]], [3, 1, [0]], [4, 1, [1]]]);
    expect(model.numPages).toBe(5);
    expect(model.frameOfPage).toEqual([0, 1, 2, 3, 4]);
    expect(model.sources).toEqual([
      { key: 'a', title: 'First lecture', numPages: 3, firstPage: 0 }, { key: 'b', title: 'Storage', numPages: 2, firstPage: 3 }]);
    expect(model.title).toBe('Systems');
    expect(pageAt(model, model.frames[3], 0)).toBe(3);
    expect(sourcePage(model, 3)).toEqual({ source: 1, page: 0 });
  });

  it('makes each PDF a chapter with its own headings below', () => {
    expect(headings).toEqual([['First lecture', 1, 1, 0], ['Layers', 2, 2, 1], ['Piers', 2, 2, 2], ['Storage', 1, 1, 3], ['Disks', 2, 2, 4], ['Awnings', 2, 2, 4]]);
    expect(model.headings.map((heading) => heading.id)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(model.chapters.map((heading) => heading.title)).toEqual(['First lecture', 'Storage']);
    expect(model.roots).toEqual(model.chapters);
    expect(model.parts).toBe(false);
    // The slide before the first section of the second PDF stands under its chapter.
    expect(model.frames.map((frame) => frame.heading?.title)).toEqual(['First lecture', 'Layers', 'Piers', 'Storage', 'Awnings']);
    expect(model.flow.map((entry) => (entry.kind === 'heading' ? entry.heading.title : entry.frame.index))).toEqual(
      ['First lecture', 0, 'Layers', 1, 'Piers', 2, 'Storage', 3, 'Disks', 'Awnings', 4]);
    expect(model.frames.map((frame) => frame.title)).toEqual(['Start', null, 'Frames', null, 'Blocks']);
  });

  it('makes a PDF without an outline one chapter, named after its title or else its key', () => {
    const plain = buildDeckModel([{ raw: pdf(['1']), key: '1' }, { raw: pdf(['1'], [], ' Notes '), key: '2' }]);
    expect(plain.headings.map((heading) => [heading.title, heading.frames.length])).toEqual([['1', 1], ['Notes', 1]]);
    expect(plain.title).toBeNull();
  });

  it('knows no parts: a part of one PDF is a heading like the others', () => {
    const chapters = [item('1 Chapter one', 0, [item('A', 0, [item('a', 0)])]), item('2 Chapter two', 1, [item('B', 1, [item('b', 1)])])];
    const parted = pdf(['1', '2'], [item('Part I', 0, chapters)]);
    const alone = buildModel(parted);
    expect(alone.parts).toBe(true);
    const together = buildDeckModel([{ raw: parted, key: '1' }, { raw: pdf(['1']), key: '2' }]);
    expect(together.parts).toBe(false);
    expect(together.headings.every((heading) => heading.rank === heading.level)).toBe(true);
  });

  it('keeps the steps of a slide', () => {
    const stepped = buildDeckModel([{ raw: pdf(['1']), key: '1' }, { raw: pdf(['1', '2', '2']), key: '2' }]);
    expect(stepped.frames[2].pages).toEqual([1, 2]);
    expect(pageAt(stepped, stepped.frames[2], 1)).toBe(3);
  });

  it('behaves as the PDF alone with a list of one, but for the key', () => {
    expect(buildDeckModel([{ raw: first, key: '' }])).toEqual(buildModel(first));
    expect(buildDeckModel([{ raw: first, key: '7' }]).headings.map((heading) => heading.title)).toEqual(['Layers', 'Piers']);
  });
});

describe('slide names in a deck of several PDFs', () => {
  const three = () => pdf(['1', '2', '3']);
  const model = buildDeckModel([{ raw: three(), key: '1' }, { raw: three(), key: '2' }]);

  it('begin with the key of the PDF', () => {
    expect(model.frames.map((frame) => frame.name)).toEqual(['1/1', '1/2', '1/3', '2/1', '2/2', '2/3']);
    expect(model.frames.map((frame) => frame.label)).toEqual(['1', '2', '3', '1', '2', '3']);
    expect(findFrame(model, '2/3')).toBe(model.frames[5]);
    expect(frameIn(model, '2', '3')).toBe(model.frames[5]);
  });

  it('stay as they are with one PDF', () => {
    expect(buildDeckModel([{ raw: three(), key: '1' }]).frames.map((frame) => frame.name)).toEqual(['1', '2', '3']);
  });

  it('keep two PDFs of one key apart', () => {
    const twice = buildDeckModel([{ raw: three(), key: 'a' }, { raw: three(), key: 'a' }]);
    expect(twice.sources.map((source) => source.key)).toEqual(['a', 'a (p. 4)']);
    expect(new Set(twice.frames.map((frame) => frame.name)).size).toBe(6);
  });
});

describe('one top heading of a PDF of a deck', () => {
  const sections = [item('First half', 1, [item('a', 1)]), item('Second half', 2, [item('b', 2)])];
  const single = pdf(['1', '2', '3'], [item('Everything', 1, sections)], 'slides.tex');
  const deck = (title?: string) => buildDeckModel([{ raw: single, key: '1', title }, { raw: pdf(['1']), key: '2' }]);

  it('is not doubled', () => {
    const model = deck();
    expect(model.headings.map((heading) => [heading.title, heading.rank])).toEqual(
      [['Everything', 1], ['First half', 2], ['Second half', 2], ['2', 1]]);
    // The slide before it stands under it too, and the heading before that slide.
    expect(model.frames[0].heading?.title).toBe('Everything');
    expect(model.flow[0]).toMatchObject({ kind: 'heading' });
    expect(model.sources[0].title).toBe('Everything');
  });

  it('stays below the words given for the PDF when it says something else', () => {
    expect(deck('Storage').headings.map((heading) => [heading.title, heading.rank]).slice(0, 3)).toEqual(
      [['Storage', 1], ['Everything', 2], ['First half', 3]]);
  });

  const oneSection = (name: string, title?: string) => {
    const one = pdf(['1', '2', '3'], [item('Agenda', 0), item(name, 1, [item('a', 1)])]);
    return buildDeckModel([{ raw: one, key: '1', title }, { raw: pdf(['1']), key: '2' }]);
  };

  it('keeps the name of a single section after the agenda', () => {
    const model = oneSection('Rigging', 'Networks');
    expect(model.headings.map((heading) => [heading.title, heading.rank])).toEqual([['Networks', 1], ['Rigging', 2], ['2', 1]]);
    expect(model.frames.map((frame) => frame.heading?.title)).toEqual(['Networks', 'Rigging', 'Rigging', '2']);
  });

  it('is the chapter when it says the same, without case, numbers and punctuation', () => {
    const model = oneSection('2. NETWORKS:', 'Networks');
    expect(model.headings.map((heading) => heading.title)).toEqual(['Networks', '2']);
    expect(model.frames[0].heading?.title).toBe('Networks');
    // Titles of numbers only say the same only as written.
    expect(oneSection('2024', '2025').headings.map((heading) => heading.title)).toEqual(['2025', '2024', '2']);
  });

  it('names the chapter when no words are given', () => {
    expect(oneSection('Rigging').headings.map((heading) => heading.title)).toEqual(['Rigging', '2']);
  });

  it('is doubled when slides stand beside it', () => {
    const beside = pdf(['1', '2', '3'], [item('Everything', 0, sections), item('Appendix', 2)]);
    const model = buildDeckModel([{ raw: beside, key: '1' }, { raw: pdf(['1']), key: '2' }]);
    expect(model.headings.map((heading) => [heading.title, heading.rank]).slice(0, 2)).toEqual([['1', 1], ['Everything', 2]]);
  });
});

describe('tags of a deck of several PDFs', () => {
  const tagged = (tags: string[], pages: Record<string, string[]>): RawDocument => ({
    ...pdf(['1', '2']),
    tagRecord: JSON.stringify({ version: 1, tags: Object.fromEntries(tags.map((tag) => [tag, { label: tag.toUpperCase() }])), pages }),
  });

  it('are one list by key, and each slide keeps its own', () => {
    const model = buildDeckModel([
      { raw: tagged(['exam'], { '1': ['exam'] }), key: '1' },
      { raw: tagged(['task', 'exam'], { '2': ['exam', 'task'] }), key: '2' },
    ]);
    expect(model.tags.map((tag) => tag.key)).toEqual(['exam', 'task']);
    expect(model.frames.map((frame) => frame.tags)).toEqual([['exam'], [], [], ['exam', 'task']]);
  });
});
