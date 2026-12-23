import { describe, expect, it } from 'vitest';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { joinPages } from '../../src/pdf/joined.js';

const fake = (name: string, numPages: number) =>
  ({ numPages, getPage: (number: number) => Promise.resolve(`${name}${number}`) }) as unknown as PDFDocumentProxy;

describe('joined pages', () => {
  const pages = joinPages([fake('a', 2), fake('b', 3), fake('c', 1)]);

  it('counts the pages through the documents', async () => {
    expect(pages.numPages).toBe(6);
    expect(await pages.getPage(0)).toBe('a1');
    expect(await pages.getPage(3)).toBe('b2');
    expect(await pages.getPage(5)).toBe('c1');
    expect(pages.where(3)).toEqual({ source: 1, page: 1 });
  });

  it('rejects a page out of range', async () => {
    await expect(pages.getPage(6)).rejects.toThrow(RangeError);
    await expect(pages.getPage(-1)).rejects.toThrow(RangeError);
  });
});
