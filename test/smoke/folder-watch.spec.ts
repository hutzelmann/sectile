import { type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { openWatched, startWatch, stateOf, stopWatch } from './serve-watch.js';
import { repo, kB, fixture } from './watch-helpers.js';

interface Listing {
  files: { name: string; time: number; hash: string; pages: number | null; title: string | null; subject: string | null; keywords: string | null }[];
  shelves: { key: string | null; name: string; title: string | null; subject: string | null; entries: { name: string; kind: string; label: string }[] }[];
}

const COURSE = ['crs-presentation.pdf', 'crs-handout.pdf', 'crs-sheets.pdf', 'crs-glossary-terms.pdf', 'crs-lab-sheets.pdf', 'crs-lab-solutions.pdf', 'deck.pdf'];

test.describe('sectile watch of a folder of courses', () => {
  test.describe.configure({ mode: 'serial' });
  let origin: string;
  let work: string;
  let folder: string;
  let server: ChildProcess;
  const listing = async (at = origin): Promise<Listing> => (await fetch(`${at}/__sectile/files`)).json() as Promise<Listing>;
  /** Waits until the server lists all the PDFs of the folder and has read the fields of each. */
  const allRead = (at = origin) => expect.poll(
    async () => (await listing(at)).files.filter((file) => file.pages !== null).map((file) => file.name),
    { message: 'every PDF of the folder is listed and read' },
  ).toEqual([...COURSE].sort());

  test.beforeAll(async ({}, testInfo) => {
    const port = 4360 + testInfo.parallelIndex;
    origin = `http://127.0.0.1:${port}`;
    work = mkdtempSync(join(tmpdir(), 'sectile-watch-test-'));
    folder = join(work, 'build');
    mkdirSync(folder);
    // Built two days ago, all of them: nothing is fresh until a build here.
    const before = new Date(Date.now() - 2 * 24 * 3600 * 1000);
    for (const name of COURSE) {
      copyFileSync(join(repo, 'test/fixtures/out', name), join(folder, name));
      utimesSync(join(folder, name), before, before);
    }
    ({ server } = await startWatch([folder, '--port', String(port), '--kinds', 'lecture']));
  });

  test.afterAll(async () => {
    if (server) await stopWatch(server);
    if (work) rmSync(work, { recursive: true, force: true });
  });

  test('returns the shelves and the fields of the PDFs', async () => {
    await allRead();
    const { files, shelves } = await listing();
    expect(shelves.map((shelf) => [shelf.key, shelf.name, shelf.title, shelf.subject, shelf.entries.map((entry) => entry.label)])).toEqual([
      ['crs', 'CRS', 'Fixture Course', 'B.Sc. Fixtures', ['Presentation', 'Handout', 'Sheets', 'Glossary terms']],
      ['crs-lab', 'CRS-Lab', 'Fixture Course Lab', 'B.Sc. Fixtures', ['Sheets', 'Solutions']],
      [null, 'Other PDFs', null, null, ['deck.pdf']],
    ]);
    expect(files.find((file) => file.name === 'crs-presentation.pdf'))
      .toMatchObject({ pages: 112, title: 'Fixture Course', subject: 'B.Sc. Fixtures', keywords: 'CRS' });
    expect(files.find((file) => file.name === 'deck.pdf')).toMatchObject({ pages: 90, title: 'Fixture Deck', keywords: null });
    // The bytes of each PDF by their SHA-256: the key under which a page keeps what it renders.
    const sha = (name: string) => createHash('sha256').update(readFileSync(join(folder, name))).digest('hex');
    expect(files.find((file) => file.name === 'crs-handout.pdf')!.hash).toBe(sha('crs-handout.pdf'));
    expect((await (await fetch(`${origin}/__sectile/state?file=deck.pdf`)).json()).head.hash).toBe(sha('deck.pdf'));
  });

  test('shows the courses on shelves, each PDF on its own card', async ({ page }) => {
    await allRead();
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.goto(`${origin}/`);
    const shelves = page.locator('#watch-index .shelf');
    await expect(shelves.locator('h2')).toHaveText(['CRS', 'CRS-Lab', 'Other PDFs']);
    await expect(shelves.locator('.about')).toHaveText(['Fixture Course · B.Sc. Fixtures', 'Fixture Course Lab · B.Sc. Fixtures', '']);
    await expect(shelves.first().locator('.name')).toHaveText(['Presentation', 'Handout', 'Sheets', 'Glossary terms']);
    await expect(shelves.nth(2).locator('.name')).toHaveText(['deck.pdf']);
    // The file name shows on hover.
    await expect(page.locator('a[data-name="crs-sheets.pdf"]')).toHaveAttribute('title', /^crs-sheets\.pdf, built /);

    // Presentation and handout begin with the same page; each has its own card all the same.
    await expect(page.locator('#watch-index li canvas')).toHaveCount(7);
    await expect(page.locator('a[data-name="crs-presentation.pdf"] .info'))
      .toHaveText(new RegExp(` · 112 pages · ${kB(fixture('crs-presentation.pdf').length)}$`));
    await expect(page.locator('a[data-name="crs-handout.pdf"] .info'))
      .toHaveText(new RegExp(` · 67 pages · ${kB(fixture('crs-handout.pdf').length)}$`));
    // Piles in pixels, by the cube root of the share of the largest PDF (112 pages): 14 for it,
    // 12 for 67 pages, 13 for 90, 5 for 4; cards of one height.
    const pile = (name: string) => page.locator(`li[data-name="${name}"]`);
    await expect(pile('crs-presentation.pdf')).toHaveAttribute('data-pile', '14');
    await expect(pile('crs-handout.pdf')).toHaveAttribute('data-pile', '12');
    await expect(pile('crs-sheets.pdf')).toHaveAttribute('data-pile', '5');
    await expect(pile('deck.pdf')).toHaveAttribute('data-pile', '13');
    // Drawn as a sheet every 2 px, the last at the full thickness.
    expect(await pile('crs-presentation.pdf').locator('a').evaluate((link) => getComputedStyle(link).boxShadow)).toContain('14px 14px');
    const heights = await page.locator('#watch-index li').evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().height)));
    expect(new Set(heights).size).toBe(1);

    await page.locator('a[data-name="crs-handout.pdf"]').click();
    await expect(page).toHaveURL(/\?file=crs-handout\.pdf$/);
  });

  test('puts each course on a tray, trays side by side where they fit', async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.goto(`${origin}/`);
    const tray = (key: string) => page.locator(`#watch-index .shelf[data-key="${key}"]`);
    await expect(page.locator('#watch-index li')).toHaveCount(7);
    const box = async (key: string) => (await tray(key).boundingBox())!;
    const [crs, lab, other] = [await box('crs'), await box('crs-lab'), await box('')];
    // Side by side: one top, the next to the right; the last one below.
    expect(lab.y).toBe(crs.y);
    expect(lab.x).toBeGreaterThan(crs.x + crs.width);
    expect(other.y).toBeGreaterThan(crs.y + crs.height);
    // A tray has a background of its own and is as wide as its cards.
    expect(await tray('crs').evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
    const cards = await tray('crs').locator('li').evaluateAll((items) => items.map((item) => item.getBoundingClientRect()));
    expect(new Set(cards.map((card) => Math.round(card.width)))).toEqual(new Set([200]));
    expect(crs.x + crs.width - (cards[3].x + cards[3].width)).toBeLessThan(20);
    // A heading that does not fit is cut and whole on hover.
    await expect(tray('crs-lab').locator('.about')).toHaveAttribute('title', 'Fixture Course Lab · B.Sc. Fixtures');

    // Narrow: one tray below the other, the cards of a tray wrap.
    await page.setViewportSize({ width: 600, height: 900 });
    const [narrow, narrowLab] = [await box('crs'), await box('crs-lab')];
    expect(narrowLab.y).toBeGreaterThan(narrow.y + narrow.height);
    const tops = await tray('crs').locator('li').evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().y)));
    expect(new Set(tops).size).toBeGreaterThan(1);
    expect(narrow.x + narrow.width).toBeLessThanOrEqual(600);
  });

  test('keeps its order when a PDF is built, and marks the build', async ({ page }) => {
    await page.goto(`${origin}/`);
    await expect(page.locator('#watch-index li')).toHaveCount(7);
    await expect(page.locator('#watch-index .shelf-fresh')).toHaveCount(0);
    const order = () => page.locator('#watch-index a[data-name]').evaluateAll((links) => links.map((link) => (link as HTMLElement).dataset.name));
    const before = await order();
    writeFileSync(join(folder, 'crs-sheets.pdf'), Buffer.concat([fixture('crs-sheets.pdf'), Buffer.from('%again\n%%EOF\n')]));
    await expect(page.locator('#watch-index .shelf[data-key="crs"] .shelf-fresh')).toHaveText('built just now');
    await expect(page.locator('li[data-name="crs-sheets.pdf"]')).toHaveClass(/fresh/);
    await expect(page.locator('#watch-index .shelf[data-key="crs-lab"] .shelf-fresh')).toHaveCount(0);
    expect(await order()).toEqual(before);
  });

  test('names the PDF shown in the toolbar and offers the PDFs by shelf in its menu', async ({ page }) => {
    await openWatched(page, `${origin}/?file=crs-presentation.pdf`);
    const button = page.getByTestId('document');
    const menu = page.getByTestId('document-menu');
    await expect(button).toHaveText('CRS › Presentation');
    await expect(button).toHaveAttribute('aria-haspopup', 'menu');
    await expect(page).toHaveTitle('CRS Presentation');
    // Not following: how long ago the PDF shown was built, the exact time on hover.
    await expect(page.getByTestId('status')).toHaveText('Built 2d ago');
    await expect(page.getByTestId('status')).toHaveAttribute('title', /^Built \S/);
    // The toolbar: the link to the list, then the PDF, then its age.
    const [home, name, age] = await Promise.all(['home', 'document', 'status'].map(async (id) => (await page.getByTestId(id).boundingBox())!));
    expect(home.x < name.x && name.x < age.x).toBe(true);

    await button.click();
    await expect(menu).toBeVisible();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(menu.locator('[data-value="follow"]')).toHaveAttribute('aria-checked', 'false');
    await expect(menu.locator('.heading')).toHaveText(['CRS', 'CRS-Lab', 'Other PDFs']);
    await expect(menu.locator('[role="menuitemradio"]'))
      .toHaveText([/^Presentation/, /^Handout/, /^Sheets/, /^Glossary terms/, /^Sheets/, /^Solutions/, /^deck\.pdf/]);
    await expect(menu.locator('[data-value="crs-presentation.pdf"] .detail')).toHaveText('2d ago');
    await expect(menu.locator('[data-value="crs-sheets.pdf"] .detail')).toHaveText(/^(just now|\d+ min ago)$/);
    // The keys of a menu: on the PDF shown first, arrows move, Escape closes.
    await expect(menu.locator('[data-value="crs-presentation.pdf"]')).toHaveAttribute('aria-checked', 'true');
    await expect(menu.locator('[data-value="crs-presentation.pdf"]')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(menu.locator('[data-value="crs-handout.pdf"]')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    // Enter on an item opens that PDF.
    await button.click();
    await expect(menu.locator('[data-value="crs-presentation.pdf"]')).toBeFocused();
    await page.keyboard.press('End');
    await expect(menu.locator('[data-value="deck.pdf"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\?file=deck\.pdf$/);
    // A PDF on "Other PDFs" goes by its file name, and its tab by its title.
    await expect(page.getByTestId('document')).toHaveText('deck.pdf');
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await expect(page).toHaveTitle('Fixture Deck');
  });

  test('leads from a PDF back to the list, to the card of that PDF', async ({ page }) => {
    // A window that shows only the first tray: the next one stands below it.
    await page.setViewportSize({ width: 900, height: 380 });
    await openWatched(page, `${origin}/?file=crs-lab-solutions.pdf`);
    const home = page.getByTestId('home');
    await expect(home).toHaveAttribute('title', 'All PDFs');
    await expect(home).toHaveAttribute('href', './?from=crs-lab-solutions.pdf');
    await home.click();
    // The address no longer says where one came from: a reload does not repeat it.
    await expect(page).toHaveURL(`${origin}/`);
    const card = page.locator('a[data-name="crs-lab-solutions.pdf"]');
    await expect(card).toHaveClass(/came-from/);
    await expect(card).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    // The outline goes after a moment.
    await expect(card).not.toHaveClass(/came-from/, { timeout: 4000 });
    await page.reload();
    await expect(page.locator('a[data-name="crs-lab-solutions.pdf"]')).toBeVisible();
    await expect(page.locator('.came-from')).toHaveCount(0);
  });

  test('shows first pages kept for the same bytes, and renders only those of PDFs built since', async ({ page }) => {
    const kept = () => page.locator('#watch-index li canvas[data-kept]');
    const drawn = () => page.locator('#watch-index li canvas');
    const keptCovers = () => page.evaluate(() => new Promise<number>((resolve) => {
      const request = indexedDB.open('sectile-kept');
      request.onsuccess = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('pictures')) return resolve(0);
        const all = db.transaction('pictures').objectStore('pictures').getAllKeys();
        all.onsuccess = () => { db.close(); resolve(all.result.filter((id) => String(id).includes('|cover|')).length); };
      };
    }));
    await page.goto(`${origin}/`);
    await expect(drawn()).toHaveCount(7);
    await expect(kept()).toHaveCount(0);
    await expect.poll(keptCovers, { timeout: 10000 }).toBe(7);

    // Nothing built in between: every first page from the store.
    await page.goto(`${origin}/`);
    await expect(drawn()).toHaveCount(7);
    await expect(kept()).toHaveCount(7);

    // One built while the list was closed: only its first page is rendered. (An open list
    // draws a new first page at once, and keeps it.)
    await page.goto('about:blank');
    const before = (await stateOf(origin, 'crs-glossary-terms.pdf')).head.id;
    writeFileSync(join(folder, 'crs-glossary-terms.pdf'), Buffer.concat([fixture('crs-glossary-terms.pdf'), Buffer.from('%kept\n%%EOF\n')]));
    await expect.poll(async () => (await stateOf(origin, 'crs-glossary-terms.pdf')).head.id).not.toBe(before);
    await page.goto(`${origin}/`);
    await expect(drawn()).toHaveCount(7);
    await expect(kept()).toHaveCount(6);
    await expect(page.locator('li[data-name="crs-glossary-terms.pdf"] canvas')).not.toHaveAttribute('data-kept', 'true');
  });

  test('comes back to the place in a PDF within the tab, not in another tab', async ({ page, context }) => {
    type Viewer = { place: { slide: string } | null };
    // How far below the top of the grid a slide stands; far away while its tile is not there
    // (tiles come and go as the grid is drawn), so that polling tries again.
    const topOf = async (target: typeof page, label: string) => {
      const scroller = await target.locator('sectile-viewer .scroller').boundingBox();
      const box = await target.locator(`sectile-viewer .tile[data-label="${label}"]`).boundingBox({ timeout: 1000 }).catch(() => null);
      return scroller && box ? box.y - scroller.y : Number.POSITIVE_INFINITY;
    };
    await openWatched(page, `${origin}/?file=deck.pdf`);
    await page.evaluate(() => { (document.querySelector('sectile-viewer') as unknown as Viewer).place = { slide: '2:07' }; });
    await expect.poll(async () => Math.round(await topOf(page, '2:07'))).toBeLessThanOrEqual(30);
    // To the list and back by its card.
    await page.getByTestId('home').click();
    await expect(page).toHaveURL(`${origin}/`);
    await page.locator('a[data-name="deck.pdf"]').click();
    await expect(page).toHaveURL(/\?file=deck\.pdf$/);
    await expect(page.locator('sectile-viewer .tile[data-label="2:07"]')).toBeVisible();
    await expect.poll(async () => Math.round(await topOf(page, '2:07'))).toBeLessThanOrEqual(30);

    // Another tab starts at the top.
    const other = await context.newPage();
    await other.goto(`${origin}/?file=deck.pdf`);
    await expect(other.locator('sectile-viewer canvas.preview[data-ready]').first()).toBeVisible();
    await expect.poll(() => other.evaluate(() => (document.querySelector('sectile-viewer') as unknown as Viewer).place?.slide)).toBe('1');
    await other.close();
  });

  test('names the list after the repository, the folder or --title', async ({ page }, testInfo) => {
    // Outside a repository: the folder's name. Outside the home folder: the whole path.
    await page.goto(`${origin}/`);
    await expect(page).toHaveTitle('build · PDFs');
    await expect(page.locator('#watch-index .folder')).toHaveText(folder);
    await expect(page.locator('#watch-index h1')).toHaveText('build');
    // In a repository: its name; a worktree has a file named .git, a clone a folder.
    const repo = join(work, 'course');
    mkdirSync(join(repo, '.git'), { recursive: true });
    mkdirSync(join(repo, 'build'));
    copyFileSync(join(repo, '../build/crs-sheets.pdf'), join(repo, 'build/crs-sheets.pdf'));
    for (const [args, title] of [[[], 'course · PDFs'], [['--title', 'Winter <term>'], 'Winter <term> · PDFs']] as const) {
      const port = 4400 + testInfo.parallelIndex;
      // A home folder that holds the repository: its path is written from ~.
      const { server: own } = await startWatch([join(repo, 'build'), '--port', String(port), ...args], { ...process.env, HOME: work });
      try {
        await page.goto(`http://127.0.0.1:${port}/`);
        await expect(page).toHaveTitle(title);
        await expect(page.locator('#watch-index h1')).toHaveText(title.replace(' · PDFs', ''));
        await expect(page.locator('#watch-index .folder')).toHaveText('~/course/build');
        await expect(page.locator('#watch-index .folder')).toHaveAttribute('title', join(repo, 'build'));
      } finally {
        await stopWatch(own);
      }
    }
  });

  test('orders the kinds as --kinds says', async ({}, testInfo) => {
    const port = 4380 + testInfo.parallelIndex;
    const { server: own } = await startWatch([folder, '--port', String(port), '--kinds', 'sheets,handout']);
    try {
      const { shelves } = await listing(`http://127.0.0.1:${port}`);
      expect(shelves[0].entries.map((entry) => entry.label)).toEqual(['Sheets', 'Handout', 'Glossary terms', 'Presentation']);
    } finally {
      await stopWatch(own);
    }
  });

  test('orders the kinds alphabetically without --kinds (scenario: Default order)', async ({}, testInfo) => {
    const port = 4380 + testInfo.parallelIndex;
    const { server: own } = await startWatch([folder, '--port', String(port)]);
    try {
      const { shelves } = await listing(`http://127.0.0.1:${port}`);
      expect(shelves[0].entries.map((entry) => entry.label)).toEqual(['Glossary terms', 'Handout', 'Presentation', 'Sheets']);
    } finally {
      await stopWatch(own);
    }
  });
});
