import { readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

type Viewer = HTMLElement & { reload(url?: string): Promise<boolean> };

/** Opens the standalone page and waits until the grid shows previews and all headings. */
async function openDeck(page: Page, path = './'): Promise<void> {
  await page.addInitScript(() => {
    document.addEventListener('ready', () => { (window as unknown as { __ready: boolean }).__ready = true; });
  });
  await page.goto(path);
  await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => '__ready' in window)).toBe(true);
}

/** The size of a fixture as the viewer writes it. */
function sizeOf(name: string): string {
  const bytes = statSync(fileURLToPath(new URL(`../fixtures/out/${name}`, import.meta.url))).size;
  const kilobytes = Math.max(1, Math.round(bytes / 1e3));
  return kilobytes < 1000 ? `${kilobytes} kB` : `${(bytes / 1e6).toFixed(1)} MB`;
}

test.describe('file size', () => {
  test('names the size on the download button (scenario: Small PDF)', async ({ page }) => {
    await openDeck(page);
    const download = page.getByTestId('download');
    await expect(download).toHaveAttribute('aria-label', `Download PDF (${sizeOf('deck.pdf')})`);
    await expect(download).toHaveAttribute('title', `Download PDF (${sizeOf('deck.pdf')})`);
  });

  test('takes the length from the whole file when the server reports none (scenario: No length reported)', async ({ page }) => {
    // A server that sends the PDF in chunks without a length, so no ranges either.
    const body = readFileSync(fileURLToPath(new URL('../fixtures/out/deck.pdf', import.meta.url)));
    const lengths: (string | undefined)[] = [];
    const server = createServer((_req, res) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.writeHead(200, { 'Content-Type': 'application/pdf' });
      for (let at = 0; at < body.length; at += 8192) res.write(body.subarray(at, at + 8192));
      res.end();
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/deck.pdf`;
      page.on('response', (response) => { if (response.url() === url) lengths.push(response.headers()['content-length']); });
      await openDeck(page);
      await page.evaluate((src) => { document.querySelector('sectile-viewer')!.setAttribute('src', src); }, url);
      await expect(page.getByTestId('download')).toHaveAttribute('href', url);
      await expect(page.getByTestId('download')).toHaveAttribute('aria-label', `Download PDF (${sizeOf('deck.pdf')})`);
      expect(lengths).toEqual([undefined]);
    } finally {
      server.close();
    }
  });

  test('gives the size of the new version after a reload (scenario: New version)', async ({ page }) => {
    await openDeck(page);
    const download = page.getByTestId('download');
    await expect(download).toHaveAttribute('aria-label', `Download PDF (${sizeOf('deck.pdf')})`);
    expect(await page.evaluate(() => (document.querySelector('sectile-viewer') as Viewer).reload('crs-presentation.pdf'))).toBe(true);
    await expect(download).toHaveAttribute('aria-label', `Download PDF (${sizeOf('crs-presentation.pdf')})`);
  });
});

/** The cells of the table in the popover, row by row, head and totals included. */
const infoTable = (page: Page): Promise<string[][]> => page.evaluate(() => {
  const table = document.querySelector('sectile-viewer')!.shadowRoot!.querySelector('[data-testid="info-table"]') as HTMLTableElement | null;
  return table ? [...table.rows].map((row) => [...row.cells].map((cell) => cell.textContent!.trim())) : [];
});

/** The element that has focus, inside the viewer's shadow root. */
const focused = (page: Page): Promise<{ testid: string | null; text: string }> => page.evaluate(() => {
  let el: Element | null = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return { testid: el?.getAttribute('data-testid') ?? null, text: el?.textContent?.trim() ?? '' };
});

test.describe('about this PDF', () => {
  test('opens beside the other panels and closes by button, Escape and a click into the grid (scenario: Opening and closing)', async ({ page }) => {
    await openDeck(page);
    const toggle = page.getByTestId('info-toggle');
    const info = page.getByTestId('info');
    await expect(toggle).toHaveAttribute('aria-label', 'About this PDF');
    await toggle.click();
    await expect(info).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    // Beside the search options, in one row, never on top of them.
    await page.getByTestId('search-options').click();
    const panel = page.getByTestId('search-panel');
    await expect(panel).toBeVisible();
    const [a, b] = [(await info.boundingBox())!, (await panel.boundingBox())!];
    expect(Math.abs(a.y - b.y)).toBeLessThan(1);
    expect(a.x + a.width).toBeLessThanOrEqual(b.x);

    await toggle.click();
    await expect(info).toHaveCount(0);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(info).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(info).toHaveCount(0);
    await toggle.click();
    await page.locator('.tile[data-label="0:02"]').click();
    await expect(info).toHaveCount(0);
  });

  test('cannot be opened before the PDF is read (scenario: Before the PDF is read)', async ({ page }) => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    await page.route('**/deck.pdf', async (route) => { await gate; await route.continue(); });
    await page.goto('./');
    await expect(page.getByTestId('info-toggle')).toBeDisabled();
    release();
    await expect(page.getByTestId('info-toggle')).toBeEnabled();
  });

  test('names the PDF and gives its size (scenario: Deck with a title)', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('info-toggle').click();
    await expect(page.getByTestId('info-name')).toHaveText('Fixture Deck');
    await expect(page.getByTestId('info-size')).toHaveText(sizeOf('deck.pdf'));
  });

  test('says that headings are still being read, with slides and pages complete (scenario: Headings still being read)', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('info-toggle').click();
    // The fixture is read in one piece; the share of the outline read is set as a slow line leaves it.
    await page.evaluate(() => { (document.querySelector('sectile-viewer') as unknown as { _structure: number })._structure = 0.4; });
    await expect(page.getByTestId('info-size')).toHaveText(`${sizeOf('deck.pdf')} · reading sections 40 %`);
    expect((await infoTable(page)).at(-1)).toEqual(['4 chapters', '12', '2', '54', '90']);
  });

  test('has one row per chapter, the slides before them and the totals (scenarios: Fixture deck, Presentation)', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('info-toggle').click();
    expect(await infoTable(page)).toEqual([
      ['Chapter', 'Sections', 'Subsec.', 'Slides', 'Pages'],
      ['Before the first chapter', '–', '–', '2', '2'],
      ['0. Organization', '3', '–', '13', '22'],
      ['1. Introduction', '3', '2', '13', '22'],
      ['2. Tidal Modelling', '3', '–', '13', '22'],
      ['3. Cartography', '3', '–', '13', '22'],
      ['4 chapters', '12', '2', '54', '90'],
    ]);
    // The short head of Subsections says the whole word on hover and to assistive technology.
    const subsections = page.getByTestId('info-table').getByRole('columnheader', { name: 'Subsections', exact: true });
    await expect(subsections).toHaveText('Subsec.');
    await expect(subsections).toHaveAttribute('title', 'Subsections');
    // Each chapter is marked in its colour; the slides before them are not.
    const marks = await page.evaluate(() => [...document.querySelector('sectile-viewer')!.shadowRoot!
      .querySelectorAll('[data-testid="info-table"] tbody th')].map((th) => getComputedStyle(th).borderLeftColor));
    expect(new Set(marks.slice(1)).size).toBe(4);
    expect(marks[0]).toBe('rgba(0, 0, 0, 0)');
  });

  test('takes the sections as rows under a single chapter (scenario: One chapter)', async ({ page }) => {
    await openDeck(page, './?file=groups.pdf');
    await page.getByTestId('info-toggle').click();
    const table = await infoTable(page);
    expect(table.map((row) => row[0])).toEqual([
      'Section', 'Before the first section', '1.1 Docking Principles', '1.2 Case Studies', '1.3 Summary', '3 sections',
    ]);
    expect(table[0]).toEqual(['Section', 'Subsec.', 'Pages']);
    expect(table.at(-1)).toEqual(['3 sections', '6', '32']);
    expect(table[1]).toEqual(['Before the first section', '–', '1']);
  });

  test('leaves out Pages for a handout (scenario: Handout)', async ({ page }) => {
    await openDeck(page, './?file=crs-handout.pdf');
    await page.getByTestId('info-toggle').click();
    expect((await infoTable(page))[0]).toEqual(['Chapter', 'Sections', 'Subsec.', 'Pages']);
  });

  test('leaves out Subsections without groups (scenario: No subsections)', async ({ page }) => {
    await openDeck(page, './?file=sections.pdf');
    await page.getByTestId('info-toggle').click();
    expect((await infoTable(page))[0]).toEqual(['Chapter', 'Sections', 'Slides', 'Pages']);
  });

  test('gives one line for a PDF without headings (scenario: Plain PDF)', async ({ page }) => {
    await openDeck(page, './?file=plain.pdf');
    await page.getByTestId('info-toggle').click();
    await expect(page.getByTestId('info-line')).toHaveText('5 pages');
    await expect(page.getByTestId('info-table')).toHaveCount(0);
    await expect(page.getByTestId('info-name')).toHaveText('plain.pdf');
  });

  test('counts the whole PDF under a search and with sections folded (scenarios: Under a search, Folded)', async ({ page }) => {
    await openDeck(page);
    const before = ['4 chapters', '12', '2', '54', '90'];
    await page.getByTestId('search').fill('Keelboat');
    await expect(page.getByTestId('search-status')).toContainText('of 54');
    await page.getByTestId('info-toggle').click();
    expect((await infoTable(page)).at(-1)).toEqual(before);
    // A press on a button of the toolbar beside the open panel only closes it: closed first, and opened again over the folded sections.
    await page.keyboard.press('Escape');
    await page.getByTestId('search-clear').click();
    const fold = page.getByTestId('collapse-all');
    while ((await fold.getAttribute('data-step')) !== 'open') await fold.click();
    await page.getByTestId('info-toggle').click();
    await expect(page.getByTestId('info')).toBeVisible();
    expect((await infoTable(page)).at(-1)).toEqual(before);
  });

  test('goes to a chapter and stays open (scenario: Walking through the chapters)', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('info-toggle').click();
    await page.getByTestId('info').getByRole('button', { name: '2. Tidal Modelling' }).click();
    await expect(page.getByTestId('crumbs').locator('.crumb')).toHaveText(['2. Tidal Modelling']);
    await expect(page.getByTestId('info')).toBeVisible();
    await page.getByTestId('info').getByRole('button', { name: '3. Cartography' }).click();
    await expect(page.getByTestId('crumbs').locator('.crumb')).toHaveText(['3. Cartography']);
  });

  test('closes after going to a chapter in a narrow viewer (scenario: Narrow viewer)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await openDeck(page);
    await page.getByTestId('info-toggle').click();
    await expect(page.getByTestId('info')).toBeInViewport();
    await page.getByTestId('info').getByRole('button', { name: '2. Tidal Modelling' }).click();
    await expect(page.getByTestId('info')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: '2. Tidal Modelling', exact: true })).toBeInViewport();
  });

  test('takes focus on opening, offers the rows of chapters to Tab, and gives focus back on Escape (scenario: Keyboard)', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('info-toggle').focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => focused(page)).toMatchObject({ testid: 'info' });
    await page.keyboard.press('Tab');
    expect((await focused(page)).text).toBe('0. Organization');
    await page.keyboard.press('Tab');
    expect((await focused(page)).text).toBe('1. Introduction');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('crumbs').locator('.crumb')).toHaveText(['1. Introduction']);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('info')).toHaveCount(0);
    await expect.poll(() => focused(page)).toMatchObject({ testid: 'info-toggle' });
  });
});

/** What a contents entry shows after its title: its count, or nothing. */
const countOf = (page: Page, title: string): Promise<string> => page.evaluate((name) => {
  const entries = [...document.querySelector('sectile-viewer')!.shadowRoot!.querySelectorAll('.toc-entry')];
  const entry = entries.find((each) => each.getAttribute('aria-label') === name)!;
  const content = getComputedStyle(entry, '::after').content;
  return content === 'none' || content === 'normal' ? '' : content.replace(/"/g, '');
}, title);

test.describe('counts in the table of contents', () => {
  test('show the slides below each heading, outside its name (scenario: Chapter and sections)', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('toc-toggle').click();
    const toc = page.getByTestId('toc');
    await expect(toc).toBeVisible();
    expect(await countOf(page, '0. Organization')).toBe('13');
    expect(await countOf(page, '1. Organization part 1')).toBe('4');
    // The same number as beside the heading in the grid.
    await expect(page.locator('.heading-button[aria-label="0. Organization"]')).toHaveAttribute('data-count', '13');
    await expect(toc.getByRole('button', { name: '0. Organization', exact: true })).toHaveCount(1);
    // At the right end of the entry, after the title.
    const [entry, title] = await page.evaluate(() => {
      const root = document.querySelector('sectile-viewer')!.shadowRoot!;
      const button = root.querySelector('.toc-entry[aria-label="0. Organization"]')!;
      const box = (el: Element) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right }; };
      return [box(button), box(button.querySelector('.toc-title')!)];
    });
    expect(entry.right - title.right).toBeGreaterThan(14);
  });

  test('give way to the page each heading starts on, for readers (toc-numbers="pages")', async ({ page }) => {
    await openDeck(page);
    await page.locator('sectile-viewer').evaluate((viewer) => viewer.setAttribute('toc-numbers', 'pages'));
    await page.getByTestId('toc-toggle').click();
    await expect(page.getByTestId('toc')).toBeVisible();
    // The label of the slide each heading is shown before.
    expect(await countOf(page, '0. Organization')).toBe('0:01');
    expect(await countOf(page, '1. Organization part 1')).toBe('0:02');
    // Back to the counts.
    await page.locator('sectile-viewer').evaluate((viewer) => viewer.setAttribute('toc-numbers', 'slides'));
    await expect.poll(() => countOf(page, '0. Organization')).toBe('13');
  });

  test('stay those of the whole PDF under a search (scenario: Under a search)', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('toc-toggle').click();
    await page.getByTestId('search').fill('Keelboat');
    await expect(page.locator('.toc-entry.dim[aria-label="0. Organization"]')).toHaveCount(1);
    expect(await countOf(page, '0. Organization')).toBe('13');
    expect(await countOf(page, '2. Tidal Modelling')).toBe('13');
  });

  test('leave the page labels of the problems of a sheet as they are (scenario: Exercise sheet)', async ({ page }) => {
    await openDeck(page, './?file=sheet.pdf');
    await page.getByTestId('toc-toggle').click();
    const parts = page.getByTestId('toc-part');
    await expect(parts.first()).toBeVisible();
    expect(await parts.evaluateAll((els) => els.filter((el) => el.hasAttribute('data-count')).length)).toBe(0);
    await expect(parts.first().locator('.part-page')).toHaveText('1');
    expect(await countOf(page, '1. Part 1')).toBe('1');
  });
});
