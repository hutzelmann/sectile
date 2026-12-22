import { expect, test, type Page } from '@playwright/test';

/** Asks the library in the page for the cover of a PDF, or of a part of one as a `blob:` address. */
const probe = (page: Page, source: { url: string } | { cut: string; bytes: number } | { text: string }) =>
  page.evaluate(async (source) => {
    const { probeCover } = await import(new URL('sectile.js', document.baseURI).href) as typeof import('../../src/index.js');
    let url: string;
    if ('url' in source) url = source.url;
    else {
      const part = 'text' in source ? source.text
        : (await (await fetch(source.cut)).arrayBuffer()).slice(0, source.bytes);
      url = URL.createObjectURL(new Blob([part]));
    }
    const { cover, problem } = await probeCover(url, 200);
    return { pages: cover?.pages ?? null, width: cover?.canvas.width ?? null, problem };
  }, source);

test.describe('why a PDF has no cover', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('./kept.html?file=small.pdf');
  });

  test('gives the picture and the page count, and no reason (scenario: Readable PDF)', async ({ page }) => {
    expect(await probe(page, { url: 'small.pdf' })).toEqual({ pages: 7, width: 200, problem: null });
  });

  test('says that a PDF needs a password (scenario: Protected PDF)', async ({ page }) => {
    expect(await probe(page, { url: 'locked.pdf' })).toEqual({ pages: null, width: null, problem: 'password' });
  });

  test('says that a PDF is damaged (scenario: Damaged PDF)', async ({ page }) => {
    const damaged = { pages: null, width: null, problem: 'damaged' };
    expect(await probe(page, { cut: 'small.pdf', bytes: 1500 })).toEqual(damaged);
    expect(await probe(page, { text: 'hello' })).toEqual(damaged);
  });

  test('gives no other reason for a PDF that is not there', async ({ page }) => {
    expect(await probe(page, { url: 'missing.pdf' })).toEqual({ pages: null, width: null, problem: 'unreadable' });
  });
});
