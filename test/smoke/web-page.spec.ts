import { expect, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { chooseAfter } from './chooser.js';
import { card, cards, choose, covered, deckSelect, fixture, group, open, pick, removeCard, shown, TALK, test, viewer } from './web-helpers.js';

test.describe('the page under /sectile/', () => {
  test('says what it does, and asks for nothing outside its folder (scenario: First visit)', async ({ page }) => {
    const paths: string[] = [];
    page.on('request', (request) => paths.push(new URL(request.url()).pathname));
    await page.goto('./sectile/');
    await expect(page.getByRole('heading', { level: 1, name: 'Large PDFs at a glance' })).toBeVisible();
    await expect(page.getByTestId('choose')).toHaveText('Choose PDFs');
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('choose')).toBeFocused();
    await expect(page.getByText('Nothing is uploaded.')).toBeVisible();
    // Said once, not again below the page.
    expect((await page.locator('body').innerText()).match(/uploaded|sends nothing/g)).toEqual(['uploaded']);
    await expect(page.getByTestId('drop')).toContainText('Add several at once: group those that belong together into one overview.');
    // The drawing says the same again: a reader of the screen hears the sentence only.
    await expect(page.locator('#empty svg')).toHaveAttribute('aria-hidden', 'true');
    await expect(page.locator('#empty li, #empty kbd')).toHaveCount(0);
    await page.waitForLoadState('networkidle');
    expect(paths.filter((path) => !path.startsWith('/sectile/'))).toEqual([]);
    expect(paths).toContain('/sectile/sectile.js');
  });

  test('a shared link to it has a title, a sentence and a picture, which the page itself does not load (scenario: Shared link)', async ({ page }) => {
    const { homepage } = JSON.parse(readFileSync('package.json', 'utf8')) as { homepage: string };
    const paths: string[] = [];
    page.on('request', (request) => paths.push(new URL(request.url()).pathname));
    await page.goto('./sectile/');
    await page.waitForLoadState('networkidle');
    const tags = Object.fromEntries(await page.locator('meta[property^="og:"], meta[name^="twitter:"]')
      .evaluateAll((all) => all.map((one) => [one.getAttribute('property') ?? one.getAttribute('name'), one.getAttribute('content')!])));
    expect(tags).toEqual({
      'og:type': 'website', 'og:title': 'sectile: every page of a PDF at once', 'og:url': homepage,
      'og:description': expect.stringMatching(/^See every page of a PDF at once/),
      'og:image': `${homepage}preview.png`, 'og:image:width': '1280', 'og:image:height': '640',
      'og:image:alt': expect.any(String), 'twitter:card': 'summary_large_image',
    });
    expect(await page.locator('meta[name="description"]').getAttribute('content')).toContain(tags['og:description']);
    expect(homepage).toMatch(/^https:\/\/.+\/$/);
    // The file the address names lies beside the page, with the stated size (the header of a PNG).
    const picture = readFileSync(`dist/site/${tags['og:image'].slice(homepage.length)}`);
    expect([picture.readUInt32BE(16), picture.readUInt32BE(20)].map(String)).toEqual([tags['og:image:width'], tags['og:image:height']]);
    expect(paths).not.toContain('/sectile/preview.png');
  });

  test('ends with what it is and where its code is, in new tabs (scenario: Footer)', async ({ page }) => {
    const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
    await open(page);
    const footer = page.getByRole('contentinfo');
    await expect(footer).toContainText('Like the Roman opus sectile: one picture made of many pieces.');
    await expect(footer.locator('i[lang="la"]')).toHaveText('opus sectile');
    await expect(footer).toContainText('Free and open source.');
    const links = footer.getByRole('link');
    await expect(links).toHaveText([/^See the code/, /^Report a problem/, new RegExp(`^What's new in ${version}`)]);
    for (const link of await links.all()) {
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      await expect(link).toHaveAccessibleName(/\(opens in a new tab\)$/);
      await expect(link).toHaveCSS('text-decoration-line', 'underline');
      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(24);
    }
    // The commit is not on the page: the tooltip holds it, and a report takes it along.
    const newest = page.getByTestId('version');
    await expect(newest).toHaveAttribute('title', new RegExp(`^Version ${version} \\([0-9a-f]{7,}\\)$`));
    const commit = (await newest.getAttribute('title'))!.match(/\((.*)\)/)![1]!;
    await expect(footer).not.toContainText(commit);
    const report = new URL((await links.nth(1).getAttribute('href'))!);
    expect(report.searchParams.get('body')).toBe(`\n\nsectile ${version}, commit ${commit}`);
    await expect(newest).toHaveAttribute('href', /\/blob\/HEAD\/CHANGELOG\.md$/);
    // The list ends the same way, and the viewer has no footer.
    await pick(page, 'plain.pdf');
    await expect(links).toHaveCount(3);
    await card(page, 'plain.pdf').click();
    await shown(page, 'plain.pdf');
    await expect(footer).toBeHidden();
  });
});

test.describe('keyboard, names and focus', () => {
  test.beforeEach(({ page }) => open(page));

  /** Presses Tab until the element has the focus. */
  async function tabTo(page: Page, target: Locator, key = 'Tab'): Promise<void> {
    for (let i = 0; i < 60; i++) {
      if (await target.evaluate((element) => element === document.activeElement)) return;
      await page.keyboard.press(key);
    }
    await expect(target).toBeFocused();
  }

  test('a PDF opened from the list by Enter or Space shows the ring of the keys on its first page, opened by a click none: card, "Open as one overview" and the chooser of the toolbar (scenario: Opened from the list)', async ({ page }) => {
    await pick(page, ...TALK);
    await covered(page, 3);
    await group(page);
    const tiles = page.locator('sectile-viewer:not([hidden]) .tile');
    const framed = async () => {
      await expect(tiles.first()).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])')?.shadowRoot?.activeElement?.className)).toBe('scroller');
      return tiles.evaluateAll((all) => all.filter((tile) => getComputedStyle(tile).outlineStyle !== 'none').length);
    };
    const back = async () => {
      await page.getByTestId('all-pdfs').click();
      await expect(card(page, 'plain.pdf')).toBeVisible();
    };
    for (const target of [card(page, 'plain.pdf'), page.getByTestId('lecture-open')]) {
      // The list gave its button the focus by itself; the click is what opens.
      await target.click();
      expect(await framed()).toBe(0);
      await back();
      for (const key of ['Enter', 'Space']) {
        await target.focus();
        await page.keyboard.press(key);
        expect(await framed(), key).toBe(1);
        await back();
      }
    }
    // The chooser in the toolbar: by mouse none, by keys the ring.
    await card(page, 'talk_part1.pdf').click();
    await deckSelect(page).click();
    await page.locator('[data-testid="deck-tree"] [data-name="plain.pdf"]').click();
    await shown(page, 'plain.pdf');
    expect(await framed()).toBe(0);
    await deckSelect(page).focus();
    await page.keyboard.press('Enter');
    await page.locator('[data-testid="deck-tree"] [data-name="talk_part1.pdf"]').focus();
    await page.keyboard.press('Enter');
    await shown(page, 'talk_part1.pdf');
    expect(await framed()).toBe(1);
  });

  test('does everything with the keyboard alone (scenario: Keyboard only)', async ({ page }) => {
    await tabTo(page, page.getByTestId('choose'));
    await chooseAfter(page, () => page.keyboard.press('Enter'), TALK.map(fixture));
    await covered(page, 3);
    await tabTo(page, card(page, 'talk_part2.pdf'));
    await page.keyboard.press('Space');
    await shown(page, 'talk_part2.pdf');
    await tabTo(page, deckSelect(page), 'Shift+Tab');
    // The tree opens on what is shown; the arrows move in it, Escape leaves it.
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-testid="deck-tree"] [data-name="talk_part2.pdf"]')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(deckSelect(page)).toBeFocused();
    await expect(page.getByTestId('deck-tree')).toBeHidden();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await shown(page, 'plain.pdf');
    await tabTo(page, page.getByTestId('all-pdfs'), 'Shift+Tab');
    await page.keyboard.press('Enter');
    await expect(card(page, 'plain.pdf')).toBeFocused();
    // The one button of the card opens its menu; removing is its last entry.
    await tabTo(page, page.getByRole('button', { name: 'Move or remove plain.pdf' }));
    await page.keyboard.press('Enter');
    await page.keyboard.press('End');
    await expect(page.getByRole('menuitem', { name: 'Remove plain.pdf' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(cards(page)).toHaveCount(2);
    await tabTo(page, page.getByTestId('undo'));
    await page.keyboard.press('Enter');
    await expect(cards(page)).toHaveCount(3);
    await expect(card(page, 'plain.pdf')).toBeFocused();
  });

  test('names cards and buttons by what they act on (scenario: Names)', async ({ page }) => {
    await pick(page, 'talk_part1.pdf', 'talk_part2.pdf');
    await covered(page, 2);
    await expect(page.getByRole('button', { name: /^Harbour Timetables, talk_part1\.pdf, 12 pages, \d+\skB$/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Move or remove talk_part1.pdf' })).toBeVisible();
    const box = (await page.getByTestId('move').first().boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your PDFs');
  });

  test('puts the focus into the viewer, so its keys work (scenario: Focus after opening)', async ({ page }) => {
    await pick(page, ...TALK);
    await card(page, 'talk_part1.pdf').click();
    await shown(page, 'talk_part1.pdf');
    await expect(viewer(page)).toBeFocused();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('talk_part1.pdf');
    await page.keyboard.press('/');
    await expect(page.getByTestId('search')).toBeFocused();
  });
});

test.describe('phone', () => {
  test('has no hint to drag, opens with the picker and lays the cards in one column (scenario: Phone)', async ({ browser, browserName, baseURL }) => {
    test.skip(browserName !== 'chromium', 'Firefox has no mobile emulation');
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, baseURL });
    const page = await context.newPage();
    await open(page);
    await expect(page.getByTestId('choose')).toBeVisible();
    await expect(page.getByTestId('drag-hint')).toBeHidden();
    // At the narrowest width the area and its button are whole.
    await page.setViewportSize({ width: 320, height: 640 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    const area = (await page.getByTestId('drop').boundingBox())!;
    const button = (await page.getByTestId('choose').boundingBox())!;
    expect(button.x).toBeGreaterThanOrEqual(area.x);
    expect(button.x + button.width).toBeLessThanOrEqual(area.x + area.width);
    expect(button.height).toBeGreaterThanOrEqual(44);
    await page.setViewportSize({ width: 390, height: 844 });
    await pick(page, 'talk_part1.pdf');
    // Adding opens nothing: the list says it is ready and offers to open it.
    await expect(page.getByTestId('ready')).toHaveText('1 PDF is ready.');
    await page.getByTestId('open-only').tap();
    await shown(page, 'talk_part1.pdf');
    // The menu says what is open: the title the PDF gives itself does not stand beside it.
    await expect(page.locator('sectile-viewer:not([hidden]) .doc-title')).toBeHidden();
    // Adding PDFs is a page with a plus, not the plus that zooms in.
    expect(await page.getByTestId('deck-add').locator('svg').innerHTML()).not.toBe(await page.locator('sectile-viewer:not([hidden]) [data-testid="zoom-in"] svg').innerHTML());
    // Enlarged, a page whose number is its place says the place once.
    await page.locator('sectile-viewer:not([hidden]) .tile .thumb').nth(1).tap();
    await expect(page.getByTestId('lightbox-place')).toHaveText(/^2 of \d+$/);
    await expect(page.getByTestId('lightbox-label')).toBeHidden();
    await expect(page.locator('sectile-lightbox .steps')).toHaveCount(0);
    await page.getByTestId('lightbox-close').tap();
    // The back gesture of a phone: the list, and nothing is lost.
    await page.goBack();
    await expect(card(page, 'talk_part1.pdf')).toBeVisible();
    await card(page, 'talk_part1.pdf').tap();
    await shown(page, 'talk_part1.pdf');
    await page.getByTestId('all-pdfs').tap();
    await pick(page, 'talk_part2.pdf', 'plain.pdf');
    await expect(cards(page)).toHaveCount(3);
    const boxes = await cards(page).evaluateAll((all) => all.map((one) => one.getBoundingClientRect().toJSON() as DOMRect));
    expect(new Set(boxes.map((box) => Math.round(box.x))).size).toBe(1);
    expect(boxes[0].width).toBeGreaterThan(300);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await context.close();
  });
});

test.describe('nothing leaves the browser', () => {
  test('asks only its own folder, and sends nothing (scenario: Requests while using the page)', async ({ page, context, baseURL }) => {
    const requests: { url: string; body: string | null }[] = [];
    context.on('request', (request) => requests.push({ url: request.url(), body: request.postData() }));
    await open(page);
    await pick(page, ...TALK);
    await covered(page, 3);
    await card(page, 'talk_part1.pdf').click();
    await shown(page, 'talk_part1.pdf');
    await viewer(page).evaluate((element) => (element as unknown as { search(query: string): void }).search('page'));
    await expect(page.getByTestId('search-status')).toContainText('of 12');
    await choose(page, 'plain.pdf');
    await shown(page, 'plain.pdf');
    await page.getByTestId('all-pdfs').click();
    await removeCard(page, 'plain.pdf');
    await page.getByTestId('undo').click();
    await expect(cards(page)).toHaveCount(3);
    await page.waitForLoadState('networkidle');

    const own = `${baseURL}sectile/`;
    expect(requests.map(({ url }) => url).filter((url) => !/^(blob|data):/.test(url) && !url.startsWith(own))).toEqual([]);
    expect(requests.filter(({ body }) => body !== null)).toEqual([]);
    expect(requests.map(({ url }) => url)).toContain(`${own}pdf.worker.js`);
  });

  test('has the browser refuse a request to another host (scenario: Policy)', async ({ page, context, errors, violations, baseURL }) => {
    // Every request over the network that is not to the page's own server.
    const outside: string[] = [];
    context.on('request', (request) => { if (/^https?:/.test(request.url()) && !request.url().startsWith(baseURL!)) outside.push(request.url()); });
    // Should the policy fail, the request still does not leave the machine.
    await context.route('https://example.org/**', (route) => route.abort());
    await open(page);
    expect(await page.evaluate(() => fetch('https://example.org/').then(() => 'sent', () => 'refused'))).toBe('refused');
    await expect.poll(() => violations).toEqual([expect.stringMatching(/^connect-src https:\/\/example\.org/)]);
    expect(outside).toEqual([]);
    violations.length = 0;
    errors.length = 0;
  });
});

test.describe('nothing is kept', () => {
  /** The reader's settings the viewer keeps: numbers and switches that name no PDF. */
  const SETTINGS = ['sectile.zoom', 'sectile.zoom-fills', 'sectile.minimap', 'sectile.appearance', 'sectile.talk-line', 'sectile.unmatched', 'sectile.selection', 'sectile.changes', 'sectile.click-hint'];

  test('starts empty after a reload and has stored nothing of the PDFs (scenarios: Reload, Storage)', async ({ page }) => {
    await open(page);
    await pick(page, ...TALK);
    await covered(page, 3);
    await card(page, 'talk_part1.pdf').click();
    await shown(page, 'talk_part1.pdf');
    // Everything that makes the viewer remember something: search, zoom, the map, a selection.
    await expect(page.getByTestId('search-status')).toHaveText('');
    await page.getByTestId('search').fill('talk');
    await expect(page.getByTestId('search-status')).toContainText('of 12');
    await page.getByTestId('search').fill('');
    await page.getByTestId('zoom-in').click();
    await page.getByTestId('settings-toggle').click();
    await page.getByTestId('set-map').click();
    await page.getByTestId('set-talkLine').click();
    await page.getByTestId('look-dark').click();
    await page.getByTestId('settings-toggle').click();
    await page.locator('sectile-viewer:not([hidden]) .tile[data-label="2"]').click();
    await page.getByTestId('selection-toggle').click();
    // Writes to a store would be behind the previews.
    await page.waitForTimeout(1000);
    await page.reload();

    await expect(page.getByTestId('choose')).toBeVisible();
    await expect(cards(page)).toHaveCount(0);
    await expect(viewer(page)).toHaveCount(0);
    await expect(page).toHaveTitle('sectile');
    await expect(page.locator('body')).not.toContainText(/talk_part|plain\.pdf/);
    const kept = await page.evaluate(async () => ({
      local: Object.entries(window.localStorage),
      session: Object.entries(window.sessionStorage),
      databases: (await indexedDB.databases()).map((database) => database.name),
      caches: await caches.keys(),
      cookies: document.cookie,
      state: history.state as unknown,
    }));
    expect(kept.local.length).toBeGreaterThan(0);
    for (const [name, value] of kept.local) {
      expect(SETTINGS).toContain(name);
      expect(value).toMatch(/^(\d+(\.\d+)?|light|dark)$/);
    }
    expect(kept).toMatchObject({ session: [], databases: [], caches: [], cookies: '', state: null });
  });
});
