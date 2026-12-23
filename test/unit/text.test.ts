import { describe, expect, it, vi } from 'vitest';
import { buildModel } from '../../src/core/model.js';
import { combineFrameText, extractFrameText, extractPage, extractPageText, keptLines, pageLines, type PdfTextSource } from '../../src/pdf/text.js';
import { openFixture, rawFixture } from './helpers.js';

describe('frame text', () => {
  it('puts the built slide first and adds only the words of earlier steps it lacks', () => {
    expect(combineFrameText([])).toBe('');
    expect(combineFrameText(['only'])).toBe('only');
    expect(combineFrameText(['a b', 'a b c', 'x a b c d'])).toBe('x a b c d');
    expect(combineFrameText(['a gone', 'a b'])).toBe('a b gone');
  });

  it('gives from page texts what reading the frame gives', async () => {
    const model = buildModel(await rawFixture('deck.pdf'));
    const doc = await openFixture('deck.pdf');
    try {
      for (const frame of model.frames.filter((each) => each.pages.length > 1)) {
        const texts: string[] = [];
        for (const page of frame.pages) texts.push(await extractPageText(doc, page));
        expect(combineFrameText(texts)).toBe(await extractFrameText(doc, frame.pages));
      }
    } finally {
      await doc.loadingTask.destroy();
    }
  });
});

describe('the lines of a page', () => {
  const open = async (name: string) => {
    const doc = await openFixture(name);
    return { doc, source: doc as unknown as PdfTextSource };
  };

  it('has each line with its size and place as shares of the page', async () => {
    const { doc, source } = await open('headed-deck.pdf');
    const { head } = await extractPage(source, 1);
    expect(head.portrait).toBe(false);
    expect(head.lines.find((line) => line.text === 'The layer model')).toEqual({ text: 'The layer model', size: 0.052, top: 0.078, left: 0.042 });
    // Two runs on one baseline are one line.
    expect((await extractPage(source, 9)).head.lines.map((line) => line.text)).toContain('X X');
    await doc.loadingTask.destroy();
  });

  it.each(['deck.pdf', 'pptx.pdf', 'headed-deck.pdf'])('leaves the text of every page of %s as it was', async (name) => {
    const { doc, source } = await open(name);
    for (let page = 0; page < doc.numPages; page++) {
      expect((await extractPage(source, page)).text).toBe(await extractPageText(source, page));
    }
    await doc.loadingTask.destroy();
  });

  it('asks for the text content once', async () => {
    const getTextContent = vi.fn(() => Promise.resolve({ items: [] }));
    await extractPage({ getPage: () => Promise.resolve({ view: [0, 0, 100, 200], getTextContent }) }, 0);
    expect(getTextContent).toHaveBeenCalledTimes(1);
  });

  it('leaves turned text out', () => {
    const item = (str: string, transform: number[]) => ({ str, transform, width: 10 });
    const lines = pageLines([item('turned', [0, 10, -10, 0, 5, 5]), item('straight', [10, 0, 0, 10, 20, 50])], [0, 0, 100, 100]);
    expect(lines).toEqual([{ text: 'straight', size: 0.1, top: 0.4, left: 0.2 }]);
  });

  it('keeps the largest and the topmost lines, cut short, in their order', () => {
    const lines = Array.from({ length: 30 }, (_, i) => ({ text: 'w'.repeat(200), size: i >= 20 ? 0.05 : 0.02, top: i / 40, left: 0 }));
    const kept = keptLines(lines);
    expect(kept.map((line) => line.top * 40)).toEqual([0, 1, 2, 3, 20, 21, 22, 23, 24, 25, 26, 27]);
    expect(kept[0].text).toHaveLength(160);
  });
});
