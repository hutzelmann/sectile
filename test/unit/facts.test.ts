import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { PageFacts } from '../../src/pdf/facts.js';
import { joinPages } from '../../src/pdf/joined.js';
import { RenderStore, type KeptFacts } from '../../src/pdf/store.js';

describe('page facts', () => {
  const document = () => {
    const getTextContent = vi.fn(() => Promise.resolve({ items: [{ str: 'A heading', transform: [20, 0, 0, 20, 10, 70], width: 80 }] }));
    const doc = { getPage: () => Promise.resolve({ view: [0, 0, 200, 100], getTextContent }) } as unknown as PDFDocumentProxy;
    return { doc, getTextContent };
  };

  it('reads a page once for its text and its lines', async () => {
    const facts = await PageFacts.open(null);
    const { doc, getTextContent } = document();
    expect(facts.knows([0, 1])).toBe(false);
    expect(await facts.frameText(doc, [0, 1])).toBe('A heading');
    expect((await facts.frameHead(doc, [0, 1])).lines).toEqual([{ text: 'A heading', size: 0.2, top: 0.1, left: 0.05 }]);
    await facts.pageHead(doc, 0);
    expect(getTextContent).toHaveBeenCalledTimes(2);
    expect(facts.knows([0, 1])).toBe(true);
    expect([facts.read, facts.kept]).toEqual([2, 0]);
    await facts.pageText(doc, 0);
    expect([facts.read, facts.kept]).toEqual([2, 1]);
  });

  it('reads the lines first when they are asked first', async () => {
    const facts = await PageFacts.open(undefined);
    const { doc, getTextContent } = document();
    await facts.pageHead(doc, 0);
    expect(await facts.pageText(doc, 0)).toBe('A heading');
    expect(getTextContent).toHaveBeenCalledTimes(1);
  });
});

describe('page facts of several PDFs', () => {
  afterEach(() => vi.restoreAllMocks());

  const document = (numPages: number, name: string) => ({
    numPages,
    getPage: (number: number) => Promise.resolve({ view: [0, 0, 200, 100], getTextContent: () => Promise.resolve({ items: [{ str: `${name}${number}`, transform: [20, 0, 0, 20, 10, 70], width: 80 }] }) }),
  }) as unknown as PDFDocumentProxy;
  const docs = [document(3, 'a'), document(2, 'b')];

  it('keeps what is read under the key of its PDF, by the page within it', async () => {
    const put = vi.fn((_key: string, _facts: KeptFacts) => Promise.resolve());
    const store = { use: () => () => {}, facts: () => Promise.resolve(null), putFacts: put };
    vi.spyOn(RenderStore, 'open').mockResolvedValue(store as unknown as RenderStore);
    const facts = await PageFacts.openAll(['first', 'second'], joinPages(docs).where);
    expect(await facts.pageText(docs, 3)).toBe('b1');
    expect(await facts.frameText(docs, [1, 2])).toBe('a3 a2');
    expect((await facts.frameHead(docs, [3, 4])).lines[0].text).toBe('b2');
    expect([facts.read, facts.kept, facts.knows([2, 3]), facts.knows([0])]).toEqual([4, 0, true, false]);
    facts.close();
    const kept = Object.fromEntries(put.mock.calls.map(([key, value]) => [key, value.texts]));
    expect(kept.second).toEqual(['b1', 'b2']);
    expect(kept.first).toEqual([undefined, 'a2', 'a3']);
  });

  it('gives the links of a page as deck pages', async () => {
    const linked = { numPages: 2, getPage: () => Promise.resolve({ getAnnotations: () => Promise.resolve([{ subtype: 'Link', dest: [1] }]) }) } as unknown as PDFDocumentProxy;
    const facts = await PageFacts.openAll([null, null], joinPages([docs[0], linked]).where);
    expect(await facts.pageLinks([docs[0], linked], 3, new Map())).toEqual([4]);
  });
});
