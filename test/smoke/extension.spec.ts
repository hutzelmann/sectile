import { expect, test, type Locator, type Page } from '@playwright/test';

// An extension written in plain script in extension.html, checked against the scenarios of
// openspec/changes/extension-boundary/specs/extension-contract. Slides with an odd index in
// the deck carry its pieces; the first slide is its red box on the map.

type Demo = { change(word: string): void; refresh(): void };
type Viewer = HTMLElement & { unuse(extension: unknown): void; search(query: string): void };
type Flags = Window & {
  __demo: Demo; __ready?: boolean; __pressed?: number; __keyed?: number; __only?: boolean; __none?: boolean;
  __disposed?: boolean; __slides?: number | null;
};

async function open(page: Page): Promise<void> {
  await page.addInitScript(() => {
    document.addEventListener('ready', () => { (window as unknown as Flags).__ready = true; });
  });
  await page.goto('./extension.html');
  await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as unknown as Flags).__ready)).toBe(true);
}

const flag = <T>(page: Page, name: keyof Flags): Promise<T> => page.evaluate((key) => (window as unknown as Record<string, unknown>)[key] as T, name);

/** Sets a flag of the page and tells the viewer that the extension's data changed. */
const set = (page: Page, name: '__only' | '__none') => page.evaluate((key) => {
  const w = window as unknown as Flags;
  w[key] = true;
  w.__demo.refresh();
}, name);

const tiles = (page: Page): Locator => page.locator('.tile');
const chips = (page: Page): Locator => page.locator('.tile .demo-chip');
const bar = (page: Page): Locator => page.getByTestId('changes');
const scrollTop = (page: Page) => page.locator('.scroller').evaluate((element) => element.scrollTop);
const frameOf = (tile: Locator) => tile.evaluate((element) => Number((element as HTMLElement).dataset.frame));

test.describe('an extension in plain script', () => {
  test.beforeEach(({ page }) => open(page));

  test('is installed before the PDF is read and told of it (scenario: Before the PDF is read)', async ({ page }) => {
    await expect.poll(() => flag<number>(page, '__slides')).toBeGreaterThan(10);
  });

  test('gets the titles read from the slides of the deck (scenario: An extension)', async ({ page }) => {
    await page.locator('sectile-viewer').evaluate((viewer) => viewer.setAttribute('src', 'headed-deck.pdf'));
    const titles = () => flag<(string | null)[] | undefined>(page, '__titles' as keyof Flags);
    await expect.poll(async () => (await titles())?.length).toBe(14);
    expect((await titles())!.filter((title) => title === null)).toHaveLength(3);
    expect((await titles())![3]).toBe('Addresses');
  });

  test('puts its piece in the caption of the right cards (scenario: A piece in the caption)', async ({ page }) => {
    await expect(chips(page).first()).toHaveText('odd');
    await expect(chips(page).first()).toHaveCSS('color', 'rgb(255, 0, 0)');
    for (const tile of (await tiles(page).all()).slice(0, 6)) {
      const marked = (await frameOf(tile)) % 2 === 1;
      await expect(tile.locator('.demo-chip')).toHaveCount(marked ? 1 : 0);
      await expect(tile).toHaveAttribute('data-frame', String(await frameOf(tile)));
      expect(await tile.getAttribute('data-demo')).toBe(marked ? 'yes' : null);
      if (marked) await expect(tile.locator('.thumb')).toHaveAccessibleName(/, odd one$/);
    }
  });

  test('runs a press without selecting the slide (scenario: A piece that is a button)', async ({ page }) => {
    await chips(page).first().click();
    await chips(page).first().focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => flag<number>(page, '__pressed')).toBe(2);
    await expect(page.locator('.tile.selected')).toHaveCount(0);
    await expect(page.locator('sectile-lightbox dialog')).not.toBeVisible();
  });

  test('draws anew where the grid stands (scenario: Asked again)', async ({ page }) => {
    await page.locator('.scroller').evaluate((element) => { element.scrollTop = 600; });
    await expect.poll(() => scrollTop(page)).toBe(600);
    await page.evaluate(() => (window as unknown as Flags).__demo.change('new'));
    await expect(chips(page).first()).toHaveText('new');
    expect(await scrollTop(page)).toBe(600);
  });

  test('lets through only what it and the search let through (scenario: Filter and search)', async ({ page }) => {
    await set(page, '__only');
    await expect(chips(page)).toHaveCount(await tiles(page).count());
    const all = await tiles(page).count();
    await page.getByTestId('search').fill('Topic');
    await expect.poll(() => tiles(page).count()).toBeLessThan(all);
    for (const tile of (await tiles(page).all()).slice(0, 6)) expect((await frameOf(tile)) % 2).toBe(1);
  });

  test('says its sentence when nothing is left', async ({ page }) => {
    await set(page, '__none');
    await expect(page.getByTestId('empty')).toHaveText('Nothing odd.');
  });

  test('puts its piece on piles', async ({ page }) => {
    await page.getByTestId('collapse-all').click();
    await expect(page.locator('.stub .demo-pile').first()).toContainText('demo');
  });

  test('colours a slide on the map (the first one red)', async ({ page }) => {
    await expect.poll(() => page.locator('sectile-minimap canvas').evaluate((element) => {
      const canvas = element as HTMLCanvasElement;
      const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < data.length; i += 4) if (data[i] > 240 && data[i + 1] < 16 && data[i + 2] < 16) return true;
      return false;
    })).toBe(true);
  });

  test('owns a section of the bar, with room for the page at its end (scenario: Host content)', async ({ page }) => {
    await expect(bar(page).getByRole('group', { name: 'Demo' })).toContainText('Demo About');
    await expect(page.getByTestId('changes-toggle')).toHaveAccessibleName('Demo: show or hide the bar');
    await expect(page.getByTestId('demo-count')).toHaveText('7');
    await page.locator('sectile-viewer').evaluate((viewer) => {
      const word = document.createElement('span');
      word.slot = 'demo-actions';
      word.textContent = 'of the page';
      viewer.append(word);
    });
    await expect(bar(page).locator('slot[name="demo-actions"]')).toBeAttached();
    await expect(page.getByText('of the page')).toBeVisible();
    await page.getByTestId('changes-toggle').click();
    await expect(bar(page)).toBeHidden();
  });

  test('shows its panel and gives the focus back (scenario: Open and Escape)', async ({ page }) => {
    const button = bar(page).getByRole('button', { name: 'About' });
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.ext-panel')).toHaveText('About demo');
    await page.keyboard.press('Escape');
    await expect(page.locator('.ext-panel')).toHaveCount(0);
    await expect(button).toBeFocused();
    await button.click();
    await tiles(page).first().locator('.thumb').click();
    await expect(page.locator('.ext-panel')).toHaveCount(0);
  });

  test('draws into the lightbox', async ({ page }) => {
    await tiles(page).first().locator('.thumb').dblclick();
    await expect(page.locator('.ext-header', { hasText: 'Demo' })).toHaveText(/^Demo: \S+/);
    await expect(page.locator('.ext-overlay', { hasText: /\d/ })).toHaveText(/^\d+$/);
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.ext-header', { hasText: 'Demo' })).toHaveText('Demo: 2');
    await page.keyboard.press('x');
    await expect.poll(() => flag<number>(page, '__keyed')).toBe(1);
  });

  test('takes a key in the grid', async ({ page }) => {
    await tiles(page).first().locator('.thumb').focus();
    await page.keyboard.press('x');
    await expect.poll(() => flag<number>(page, '__keyed')).toBe(1);
  });

  test('finds a viewer that knows nothing of marks (scenario: Not installed)', async ({ page }) => {
    expect(await page.locator('sectile-viewer').evaluate((viewer) => ['marks', 'markKinds', 'marksIn'].filter((name) => name in viewer))).toEqual([]);
  });

  test('is taken off with everything it added (scenario: Taken off)', async ({ page }) => {
    await page.locator('sectile-viewer').evaluate((element) => (element as Viewer).unuse((window as unknown as Flags).__demo));
    await expect(chips(page)).toHaveCount(0);
    await expect(page.locator('.tile[data-demo]')).toHaveCount(0);
    await expect(bar(page)).toBeHidden();
    await expect(page.getByTestId('changes-toggle')).toHaveCount(0);
    expect(await flag<boolean>(page, '__disposed')).toBe(true);
    expect(await page.locator('sectile-viewer').evaluate((element) => element.shadowRoot!.adoptedStyleSheets
      .some((sheet) => [...sheet.cssRules].some((rule) => rule.cssText.includes('demo-chip'))))).toBe(false);
  });
});

test.describe('what an extension says the PDF lacks', () => {
  const lack = { name: 'filters by kind of slide', why: 'The PDF holds no record of kinds.', text: 'Say which slides are exercises.' };

  async function panel(page: Page, lacks: unknown[]): Promise<void> {
    await page.addInitScript((given) => { (window as unknown as { __lacks: unknown }).__lacks = given; }, lacks);
    await open(page);
    await page.getByTestId('info-toggle').click();
    await page.getByTestId('structure-line').click();
  }

  test('is listed under its id in the panel (scenario: Listed)', async ({ page }) => {
    await panel(page, [lack]);
    const row = page.getByTestId('structure').locator('li[data-ext="demo"]');
    await expect(row).toContainText('demo: filters by kind of slide. The PDF holds no record of kinds.');
  });

  test('copies the prompt it gives (scenario: With a prompt)', async ({ page, context, browserName }) => {
    if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await panel(page, [lack]);
    const details = page.getByTestId('structure-others');
    if (await details.getAttribute('open') === null) await details.locator('summary').click();
    await page.getByTestId('ext-prompt-copy').click();
    await expect(page.getByTestId('note')).toHaveText('Copied');
    if (browserName === 'chromium') expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(lack.text);
  });

  test('is nothing where it has nothing to say (scenario: Data from the host)', async ({ page }) => {
    await open(page);
    await page.getByTestId('info-toggle').click();
    const line = page.getByTestId('structure-line');
    if (await line.count() > 0) await line.click();
    await expect(page.locator('li[data-ext]')).toHaveCount(0);
  });
});
