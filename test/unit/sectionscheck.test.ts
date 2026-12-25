import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildModel, type RawDocument, type RawOutlineItem } from '../../src/core/model.js';
import { outlineOf, parseSections } from '../../src/core/sections.js';
import { judgeOutline, shiftPages, titleFit } from '../../src/core/sectionscheck.js';
import { extractPageText, type PdfTextSource } from '../../src/pdf/text.js';
import { openFixture, rawFixture } from './helpers.js';

const ANSWER = readFileSync(new URL('../fixtures/static/flat-deck.sections.txt', import.meta.url), 'utf8');

const UNTITLED = readFileSync(new URL('../fixtures/static/untitled-deck.sections.txt', import.meta.url), 'utf8');

let raw: RawDocument;
let answer: RawOutlineItem[];
let texts: string[];

beforeAll(async () => {
  raw = await rawFixture('flat-deck.pdf');
  answer = outlineOf(parseSections(ANSWER).files[0], { pages: 36, slides: 36 }).items;
  const doc = await openFixture('flat-deck.pdf');
  texts = await Promise.all(Array.from({ length: 36 }, (_, page) => extractPageText(doc as unknown as PdfTextSource, page)));
  await doc.loadingTask.destroy();
});

const entry = (title: string, page: number | null, children: RawOutlineItem[] = []): RawOutlineItem => ({ title, page, children });

describe('judging an outline', () => {
  const judge = (outline: readonly RawOutlineItem[]) => judgeOutline(buildModel({ ...raw, outline }), outline);

  it('says what the answer gives, with nothing wrong', () => {
    expect(judge(answer)).toEqual({ summary: '4 chapters, 4 sections, 32 of 36 slides with a title.', warnings: [] });
  });

  it('sees one top entry around everything', () => {
    expect(judge([entry('Everything', 0, answer)]).warnings)
      .toEqual(['One chapter holds nearly every slide. A level may be missing or one too many.']);
  });

  it('sees a chapter per slide', () => {
    const each = Array.from({ length: 36 }, (_, page) => entry(`Top ${page}`, page, [entry(`Slide ${page}`, page)]));
    expect(judge(each)).toEqual({
      summary: '36 chapters, 0 sections, 36 of 36 slides with a title.', warnings: ['There are 36 chapters for 36 slides.'],
    });
  });

  it('names a heading without slides', () => {
    // Its only entry points nowhere, and the next heading takes the page.
    const nothing = (title: string) => entry(title, 35, [entry('nowhere', null)]);
    const last = entry('Last', 35, [entry('Sources', 35)]);
    expect(judge([...answer, nothing('Appendix'), last]).warnings).toEqual(["'Appendix' has no slides."]);
    expect(judge([...answer, ...['A', 'B', 'C', 'D', 'E'].map(nothing), last]).warnings)
      .toEqual(["'A' has no slides.", "'B' has no slides.", "'C' has no slides.", 'and 2 more']);
  });

  const chapters = (slide: (page: number) => RawOutlineItem | null) => [0, 12, 24].map((start) => entry(`From ${start}`, start,
    Array.from({ length: 12 }, (_, i) => slide(start + i)).filter((item) => item !== null)));

  it('counts a slide without a title as listed', () => {
    const outline = chapters((page) => entry(page % 2 ? '' : `Slide ${page}`, page));
    expect(judge(outline)).toEqual({ summary: '3 chapters, 0 sections, 18 of 36 slides with a title.', warnings: [] });
    const model = buildModel({ ...raw, outline });
    expect(model.frames[1]).toMatchObject({ title: null, parts: [], heading: { title: 'From 0' } });
  });

  it('counts the slides that are not on the list', () => {
    expect(judge(chapters((page) => (page % 12 < 8 ? entry(`Slide ${page}`, page) : null))).warnings)
      .toEqual(['12 slides are missing from the list.']);
  });

  it('says how many pages are not listed where the answer breaks off', () => {
    const cut = [entry('Start', 0, Array.from({ length: 12 }, (_, page) => entry(`Slide ${page}`, page)))];
    expect(judge(cut).warnings).toContain('24 pages after page 12 are not listed. The answer looks cut off.');
  });

  it('takes a list of headings only, at any depth, without a word', () => {
    const report = [entry('One', 0, [entry('One a', 2)]), entry('Two', 18, [entry('Two a', 20)])];
    expect(judge(report)).toEqual({ summary: '2 chapters, 2 sections, 0 of 36 slides with a title.', warnings: [] });
  });

  it('sees a list of slides so short that its titles became headings', () => {
    const short = [entry('One', 0, [entry('A', 1), entry('', 2)]), entry('Two', 18, [entry('B', 19)])];
    expect(judge(short).warnings).toContain(
      'Too few slides are on the list, so every line with a title became a heading. Ask for a line for every slide, or for headings only.',
    );
    expect(buildModel({ ...raw, outline: short }).headings.map((heading) => heading.title)).toEqual(['One', 'A', 'Two', 'B']);
  });
});

describe('titles on their pages', () => {
  it('finds every title of the answer', () => {
    expect(titleFit(answer, texts)).toEqual({ asked: 32, share: 1, off: [], better: null });
  });

  it('finds that the numbers are one too low, and puts them right', () => {
    const low = shiftPages(answer, -1);
    const fit = titleFit(low, texts);
    expect(fit.share).toBeLessThan(0.75);
    expect(fit.better).toEqual({ shift: 1, share: 1 });
    expect(shiftPages(low, 1)).toEqual(answer);
    expect(titleFit(shiftPages(low, 1), texts).share).toBe(1);
  });

  it('names the pages of titles that are not there', () => {
    const moved = [...texts];
    [moved[9], moved[19]] = [moved[19], moved[9]];
    const fit = titleFit(answer, moved);
    expect(fit.off).toEqual([10, 20]);
    expect(fit.better).toBeNull();
  });

  it('asks nothing of a PDF without text', () => {
    expect(titleFit(answer, texts.map(() => ''))).toEqual({ asked: 0, share: null, off: [], better: null });
  });

  it('wants more than half the words, without case and accents', () => {
    const title = (text: string) => [entry(text, 0)];
    expect(titleFit(title('Énd-to-End Tests'), ['END TO END']).share).toBe(1);
    expect(titleFit(title('Static routes'), ['static things']).share).toBe(0);
  });

  it('looks for the printed title, not for the words added to it', () => {
    const added = (text: string) => [entry(text, 0)];
    const page = ['Kneading\nPush, fold and turn on a floured board'];
    expect(titleFit(added('Kneading | by hand'), page).share).toBe(1);
    // Added words that paraphrase the slide are no wrong page.
    expect(titleFit(added('Kneading | manual technique, ten minutes'), page).off).toEqual([]);
    expect(titleFit(added('Resting | by hand'), page).off).toEqual([1]);
    // Without a printed title there is nothing to look for.
    expect(titleFit(added('| push, fold and turn'), page).asked).toBe(0);
  });

  it('still finds shifted numbers under titles with added words', () => {
    const withAdded = (items: readonly RawOutlineItem[]): RawOutlineItem[] => items.map((item) => ({
      ...item,
      title: item.children.length === 0 && item.title ? `${item.title} | what this one shows` : item.title,
      children: withAdded(item.children),
    }));
    expect(titleFit(withAdded(answer), texts)).toEqual({ asked: 32, share: 1, off: [], better: null });
    expect(titleFit(shiftPages(withAdded(answer), -1), texts).better).toEqual({ shift: 1, share: 1 });
  });

  it('leaves a slide without a title out of the check', async () => {
    const untitled = outlineOf(parseSections(UNTITLED).files[0], { pages: 36, slides: 36 }).items;
    const doc = await openFixture('untitled-deck.pdf');
    const pages = await Promise.all(Array.from({ length: 36 }, (_, page) => extractPageText(doc as unknown as PdfTextSource, page)));
    await doc.loadingTask.destroy();
    expect(titleFit(untitled, pages)).toEqual({ asked: 29, share: 1, off: [], better: null });
    const bare = { ...await rawFixture('untitled-deck.pdf'), outline: untitled };
    expect(judgeOutline(buildModel(bare), untitled)).toEqual({ summary: '4 chapters, 4 sections, 29 of 36 slides with a title.', warnings: [] });
  });

  it('leaves headings out, and keeps an entry without a page', () => {
    expect(titleFit([entry('Nowhere on it', 0, [entry('Agenda', 1)])], texts).asked).toBe(1);
    expect(shiftPages([entry('A', null)], 1)).toEqual([entry('A', null)]);
  });
});
