import { expect, test, type Locator, type Page } from '@playwright/test';
import { installMarks } from './extensions.js';

// Frame tags (openspec/changes/frame-tags). The tagged fixture deck (tags.pdf) is the fixture
// deck with a record: task, exam, homework (axis task), example (role), grapnel (tool).
//   0:06 example · 1:03 task exam · 1:05 task homework · 1:13 task exam example
//   2:04 task exam · 2:06 example grapnel · 2:09 task homework · 3:02 grapnel · 3:03 grapnel
// 1:13 and 2:07 are "Tide Exam Grading"; 2:07 carries no tag. 1:03 and 3:03 have three steps.


/** Where the screenshots to look at go. */
const SHOT = process.env.SHOT_DIR ?? 'test-results/shots';

/** Opens a fixture in the standalone page and waits for previews and all headings. */
async function openDeck(page: Page, file = 'tags.pdf'): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __ready?: number; __filter?: unknown[] };
    document.addEventListener('ready', () => { w.__ready = (w.__ready ?? 0) + 1; });
    document.addEventListener('filter', (event) => { (w.__filter ??= []).push((event as CustomEvent).detail); });
  });
  await page.goto(`./?file=${encodeURIComponent(file)}`);
  await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => '__ready' in window)).toBe(true);
}

const panel = (page: Page): Locator => page.getByTestId('tag-panel');
/** Opens the tag panel with the tag button beside the search box. */
async function openPanel(page: Page): Promise<void> {
  if ((await page.getByTestId('tags-toggle').getAttribute('aria-expanded')) !== 'true') await page.getByTestId('tags-toggle').click();
  await panel(page).waitFor();
}
const chip = (page: Page, key: string): Locator => page.locator(`[data-testid="tag-chip"][data-tag="${key}"]`);
const count = (page: Page, key: string) => chip(page, key).getByTestId('tag-count');
const search = (page: Page): Locator => page.getByTestId('search');

test.describe('tag panel', () => {
  test('a tag button beside the search box opens a panel grouped by axis, with counts and descriptions', async ({ page }) => {
    await openDeck(page);
    const toggle = page.getByTestId('tags-toggle');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(panel(page)).toHaveCount(0);
    // In the toolbar, right after the search box, as a tool like the others.
    const after = await toggle.evaluate((node) => node.previousElementSibling?.classList.contains('search'));
    expect(after).toBe(true);
    await expect(toggle).toHaveClass(/\btool\b/);
    await toggle.click();
    const groups = await panel(page).locator('.facet-group').evaluateAll((nodes) => nodes.map((node) => ({
      axis: node.querySelector('.facet-axis')?.textContent?.trim() ?? null,
      labels: [...node.querySelectorAll('.facet-label')].map((label) => label.textContent?.trim()),
    })));
    expect(groups).toEqual([
      { axis: 'task', labels: ['Task', 'Exam', 'Homework'] },
      { axis: 'role', labels: ['Example'] },
      { axis: 'tool', labels: ['Grapnel'] },
    ]);
    for (const [key, n] of [['task', 5], ['exam', 3], ['homework', 2], ['example', 3], ['grapnel', 3]] as const) {
      await expect(count(page, key)).toHaveText(String(n));
    }
    await expect(chip(page, 'exam').locator('.facet-main')).toHaveAttribute('title', 'A task from a past exam');
    await expect(chip(page, 'homework').locator('.facet-main')).toHaveAttribute('title', 'Übung for at home');
    await page.screenshot({ path: `${SHOT}/tags-panel.png` });
  });

  test('the grid does not move when the panel opens', async ({ page }) => {
    await openDeck(page);
    const first = page.locator('.tile').first();
    const before = await first.boundingBox();
    await openPanel(page);
    expect(await first.boundingBox()).toEqual(before);
  });

  test('closes on Escape and on a click into the grid, and stays open while chips are used', async ({ page }) => {
    await openDeck(page);
    await openPanel(page);
    await chip(page, 'exam').locator('.facet-main').click();
    await expect(panel(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel(page)).toHaveCount(0);
    await openPanel(page);
    await page.locator('.tile .thumb').first().click();
    await expect(panel(page)).toHaveCount(0);
  });

  test('starts closed at 390 pixels too, with the button in the toolbar', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await openDeck(page);
    await expect(page.getByTestId('tags-toggle')).toBeVisible();
    await expect(panel(page)).toHaveCount(0);
    await openPanel(page);
    const box = await panel(page).boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  });

  test('the button counts the tags in the query and the pinned ones', async ({ page }) => {
    await openDeck(page);
    await expect(page.getByTestId('tags-count')).toHaveCount(0);
    await search(page).fill('#exam -#grapnel');
    await expect(page.getByTestId('tags-count')).toHaveText('2');
    // The line of the search takes its height above the panel when the search has run: the chip is pointed at where it then stands.
    await expect(page.getByTestId('results')).toBeVisible();
    await openPanel(page);
    await chip(page, 'example').hover();
    await chip(page, 'example').getByTestId('tag-pin').click();
    await expect(page.getByTestId('tags-count')).toHaveText('3');
  });

  test('counts follow the query and dim a chip without slides', async ({ page }) => {
    await openDeck(page);
    await openPanel(page);
    await search(page).fill('#exam');
    await expect(count(page, 'exam')).toHaveText('3');
    await expect(count(page, 'example')).toHaveText('1');
    await expect(count(page, 'homework')).toHaveText('0');
    await expect(chip(page, 'homework')).toHaveClass(/\bnone\b/);
    await expect(chip(page, 'homework')).toHaveCSS('opacity', '0.5');
    const keys = () => panel(page).getByTestId('tag-chip').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-tag')));
    expect(await keys()).toEqual(['task', 'exam', 'homework', 'example', 'grapnel']);
    await search(page).fill('grading');
    await expect(count(page, 'exam')).toHaveText('1');
    await expect(count(page, 'grapnel')).toHaveText('0');
    await search(page).fill('#exam | #homework');
    await expect(count(page, 'homework')).toHaveText('2');
  });

  test('a chip takes the colour a host page sets for its key', async ({ page }) => {
    await openDeck(page);
    await openPanel(page);
    const dot = chip(page, 'exam').locator('.facet-dot');
    const before = await dot.evaluate((node) => getComputedStyle(node).backgroundColor);
    await page.evaluate(() => document.querySelector('sectile-viewer')!.setAttribute('style', '--sectile-tag-exam: rgb(1, 2, 3)'));
    await expect(dot).toHaveCSS('background-color', 'rgb(1, 2, 3)');
    expect(before).not.toBe('rgb(1, 2, 3)');
  });
});

test.describe('chips edit the query', () => {
  const labels = (page: Page) => page.locator('.tile').evaluateAll((tiles) =>
    [...new Set(tiles.map((tile) => tile.getAttribute('data-label')))]);
  const filters = (page: Page) => page.evaluate(() =>
    ((window as unknown as { __filter?: { query: string; count: number }[] }).__filter ?? []));

  test('a click adds #tag at the end, and the grid and the host follow', async ({ page }) => {
    await openDeck(page);
    await openPanel(page);
    await search(page).fill('grading');
    await expect.poll(() => filters(page).then((list) => list.at(-1)?.query)).toBe('grading');
    await chip(page, 'exam').locator('.facet-main').click();
    await expect(search(page)).toHaveValue('grading #exam');
    await expect.poll(() => labels(page)).toEqual(['1:13']);
    await expect.poll(() => filters(page).then((list) => list.at(-1))).toEqual({ query: 'grading #exam', count: 1, total: 54, unmatched: 'hide' });
    await expect(chip(page, 'exam')).toHaveClass(/\brequired\b/);
    await expect(chip(page, 'exam').locator('.facet-main')).toHaveAttribute('aria-pressed', 'true');
  });

  test('an Alt-click leaves the tag out', async ({ page }) => {
    await openDeck(page);
    await openPanel(page);
    await chip(page, 'grapnel').locator('.facet-main').click({ modifiers: ['Alt'] });
    await expect(search(page)).toHaveValue('-#grapnel');
    await expect.poll(async () => (await labels(page)).filter((l) => ['2:06', '3:02', '3:03'].includes(l!))).toEqual([]);
    await expect(chip(page, 'grapnel')).toHaveClass(/\bexcluded\b/);
    await expect(chip(page, 'grapnel').locator('.facet-label')).toHaveCSS('text-decoration-line', 'line-through');
  });

  test('a click on an active chip removes its terms with their OR', async ({ page }) => {
    await openDeck(page);
    await openPanel(page);
    await search(page).fill('#exam | #homework');
    // The chip is pressed where it stands once the line of the search has taken its height above the panel.
    await expect(page.getByTestId('results')).toBeVisible();
    await chip(page, 'exam').locator('.facet-main').click();
    await expect(search(page)).toHaveValue('#homework');
    await expect.poll(() => labels(page)).toEqual(['1:05', '2:09']);
  });

  test('a typed term shows on its chip', async ({ page }) => {
    await openDeck(page);
    await openPanel(page);
    await search(page).fill('-#grapnel');
    await expect(chip(page, 'grapnel')).toHaveClass(/\bexcluded\b/);
    await expect(chip(page, 'exam')).not.toHaveClass(/\brequired|excluded\b/);
  });

  test('Enter acts as a click, Alt+Enter as an Alt-click', async ({ page }) => {
    await openDeck(page);
    await openPanel(page);
    await chip(page, 'exam').locator('.facet-main').focus();
    await page.keyboard.press('Alt+Enter');
    await expect(search(page)).toHaveValue('-#exam');
    await page.keyboard.press('Enter');
    await expect(search(page)).toHaveValue('');
    await page.keyboard.press('Enter');
    await expect(search(page)).toHaveValue('#exam');
  });
});

test.describe('tag list while typing', () => {
  const list = (page: Page): Locator => page.getByTestId('tag-list');
  const options = (page: Page) => list(page).locator('[role="option"]').evaluateAll((nodes) => nodes.map((node) => ({
    label: node.querySelector('.tag-option-label')?.textContent,
    count: node.querySelector('.facet-count')?.textContent,
    active: node.getAttribute('aria-selected') === 'true',
  })));

  test('typing # opens a list of all tags with their counts, the first highlighted', async ({ page }) => {
    await openDeck(page);
    await search(page).click();
    await page.keyboard.type('patching #');
    await expect(list(page)).toBeVisible();
    expect(await options(page)).toEqual([
      { label: 'Task', count: '0', active: true },
      { label: 'Exam', count: '0', active: false },
      { label: 'Homework', count: '0', active: false },
      { label: 'Example', count: '0', active: false },
      { label: 'Grapnel', count: '0', active: false },
    ]);
    await expect(search(page)).toHaveAttribute('aria-expanded', 'true');
    await page.screenshot({ path: `${SHOT}/tags-list.png` });
    // Without the word "patching", the counts are those of the deck.
    await search(page).fill('');
    await page.keyboard.type('#');
    expect((await options(page)).map((option) => option.count)).toEqual(['5', '3', '2', '3', '3']);
  });

  test('narrows as more is typed, and the arrows and Enter pick', async ({ page }) => {
    await openDeck(page);
    await search(page).click();
    await page.keyboard.type('#ex');
    expect((await options(page)).map((option) => option.label)).toEqual(['Exam', 'Example']);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(search(page)).toHaveValue('#example ');
    await expect(list(page)).toHaveCount(0);
    await expect(search(page)).toBeFocused();
  });

  test('keeps the minus', async ({ page }) => {
    await openDeck(page);
    await search(page).click();
    await page.keyboard.type('-#gr');
    await page.keyboard.press('Enter');
    await expect(search(page)).toHaveValue('-#grapnel ');
  });

  test('a click on an entry picks it, in the middle of the query too', async ({ page }) => {
    await openDeck(page);
    await search(page).click();
    await page.keyboard.type('grading #h');
    await list(page).locator('[data-tag="homework"]').click();
    await expect(search(page)).toHaveValue('grading #homework ');
  });

  test('Escape closes the list and keeps the query; a second Escape clears it', async ({ page }) => {
    await openDeck(page);
    await search(page).click();
    await page.keyboard.type('#ex');
    await page.keyboard.press('Escape');
    await expect(list(page)).toHaveCount(0);
    await expect(search(page)).toHaveValue('#ex');
    await page.keyboard.press('Escape');
    await expect(search(page)).toHaveValue('');
  });

  test('closes when the # goes and when the search box loses focus', async ({ page }) => {
    await openDeck(page);
    await search(page).click();
    await page.keyboard.type('#');
    await expect(list(page)).toBeVisible();
    await page.keyboard.press('Backspace');
    await expect(list(page)).toHaveCount(0);
    await page.keyboard.type('#e');
    await expect(list(page)).toBeVisible();
    await page.locator('.tile').first().click();
    await expect(list(page)).toHaveCount(0);
  });
});

test.describe('pinned tags', () => {
  const pin = (page: Page, key: string): Locator => chip(page, key).getByTestId('tag-pin');
  const edged = (page: Page) => page.locator('.tile:has([data-testid="pin-edge"])').evaluateAll((tiles) =>
    [...new Set(tiles.map((tile) => tile.getAttribute('data-label')))]);

  test('a pin puts an edge in the tag colour on its slides, without filtering', async ({ page }) => {
    await openDeck(page);
    await openPanel(page);
    const before = await page.locator('.tile').count();
    await chip(page, 'exam').hover();
    await pin(page, 'exam').click();
    await expect(pin(page, 'exam')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.tile')).toHaveCount(before);
    await expect(search(page)).toHaveValue('');
    await expect(count(page, 'exam')).toHaveText('3');
    // The tiles of 1:03, 1:13 and 2:04 that are drawn carry it, in the colour of the chip.
    await page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as { goTo(label: string): boolean }).goTo('1:03'));
    await expect.poll(() => edged(page)).toContain('1:03');
    const edge = page.locator('.tile[data-label="1:03"] [data-testid="pin-edge"] i');
    const colour = await chip(page, 'exam').locator('.facet-dot').evaluate((node) => getComputedStyle(node).backgroundColor);
    await expect(edge).toHaveCSS('background-color', colour);
    const box = await page.locator('.tile[data-label="1:03"]').boundingBox();
    const line = await edge.boundingBox();
    expect(Math.abs(line!.y + line!.height - (box!.y + box!.height))).toBeLessThan(1.5);
    for (const label of await edged(page)) expect(['1:03', '1:13', '2:04']).toContain(label);
    await page.screenshot({ path: `${SHOT}/tags-pin.png` });
    // A second click unpins.
    await pin(page, 'exam').click();
    await expect.poll(() => edged(page)).toEqual([]);
  });

  test('two pins give two segments; pins stay under a search', async ({ page }) => {
    await openDeck(page);
    await openPanel(page);
    await chip(page, 'exam').hover();
    await pin(page, 'exam').click();
    await chip(page, 'example').hover();
    await pin(page, 'example').click();
    await search(page).fill('-#grapnel');
    await expect(page.getByTestId('search-status')).toContainText('51 of 54');
    await page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as { goTo(label: string): boolean }).goTo('1:13'));
    const segments = page.locator('.tile[data-label="1:13"] [data-testid="pin-edge"]');
    await expect(segments).toHaveAttribute('data-tags', 'exam example');
    await expect(segments.locator('i')).toHaveCount(2);
    await expect(page.locator('.tile[data-label="2:06"]')).toHaveCount(0);
    await page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as { goTo(label: string): boolean }).goTo('1:03'));
    await expect(page.locator('.tile[data-label="1:03"] [data-testid="pin-edge"]')).toHaveCount(1);
    await expect(search(page)).toHaveValue('-#grapnel');
  });

  test('every step, small cards and piles carry the edge', async ({ page }) => {
    await openDeck(page);
    await openPanel(page);
    await chip(page, 'exam').hover();
    await pin(page, 'exam').click();
    // A button of the toolbar acts at once beside the open panel, which stays in a wide viewer.
    await page.getByTestId('overlays-toggle').click();
    await expect(page.getByTestId('overlays-toggle')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('tag-panel')).toBeVisible();
    await page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as { goTo(label: string): boolean }).goTo('1:03'));
    await expect(page.locator('.tile[data-label="1:03"] [data-testid="pin-edge"]')).toHaveCount(3);
    await page.getByTestId('overlays-toggle').click();
    // Small cards.
    await page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as { setZoom(z: number): void }).setZoom(90));
    await expect(page.locator('.tile.small').first()).toBeVisible();
    await page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as { goTo(label: string): boolean }).goTo('1:03'));
    await expect(page.locator('.tile.small[data-label="1:03"] [data-testid="pin-edge"]')).toHaveCount(1);
    // Folded into piles: the piles that hold an exam slide, and no other.
    await page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as { setZoom(z: number): void }).setZoom(220));
    const fold = page.getByTestId('collapse-all');
    while ((await fold.getAttribute('data-step')) !== 'piles') await fold.click();
    await fold.click();
    await expect(page.locator('.stub').first()).toBeVisible();
    const piles = await page.locator('.stub').evaluateAll((stubs) => stubs.map((stub) => ({
      cover: stub.getAttribute('data-cover'), edge: stub.querySelector('[data-testid="pin-edge"]') !== null,
    })));
    expect(piles.some((pile) => pile.edge)).toBe(true);
    expect(piles.some((pile) => !pile.edge)).toBe(true);
  });

  test('a pin and a mark on one slide keep their edges', async ({ page }) => {
    await openDeck(page);
    await openPanel(page);
    await installMarks(page);
    await page.evaluate(() => {
      const viewer = document.querySelector('sectile-viewer') as unknown as { marks: unknown; markKinds: unknown };
      viewer.markKinds = [{ kind: 'open', tone: 'warning' }];
      viewer.marks = [{ id: 1, label: '1:03', kind: 'open' }];
    });
    await chip(page, 'exam').hover();
    await pin(page, 'exam').click();
    await page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as { goTo(label: string): boolean }).goTo('1:03'));
    const tile = page.locator('.tile[data-label="1:03"]');
    await expect(tile.getByTestId('mark-strip')).toBeVisible();
    await expect(tile.getByTestId('pin-edge')).toBeVisible();
    const strip = await tile.getByTestId('mark-strip').boundingBox();
    const edge = await tile.getByTestId('pin-edge').boundingBox();
    // The strip runs down the picture; the edge lies below it, along the caption's bottom.
    expect(edge!.y).toBeGreaterThanOrEqual(strip!.y + strip!.height - 0.5);
  });
});

test.describe('pins last for the visit', () => {
  test('a rebuild keeps pins on tags that remain', async ({ page }) => {
    await openDeck(page);
    await openPanel(page);
    await chip(page, 'exam').hover();
    await chip(page, 'exam').getByTestId('tag-pin').click();
    await page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as { reload(url?: string): Promise<boolean> }).reload('tags.pdf'));
    await expect(chip(page, 'exam').getByTestId('tag-pin')).toHaveAttribute('aria-pressed', 'true');
    await page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as { goTo(label: string): boolean }).goTo('2:04'));
    await expect(page.locator('.tile[data-label="2:04"] [data-testid="pin-edge"]')).toHaveCount(1);
    // A version without the tag drops the pin.
    await page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as { reload(url?: string): Promise<boolean> }).reload('deck.pdf'));
    await expect(page.getByTestId('tags-toggle')).toHaveCount(0);
    await expect(page.locator('[data-testid="pin-edge"]')).toHaveCount(0);
  });

  test('loading the page again starts without pins', async ({ page }) => {
    await openDeck(page);
    await openPanel(page);
    await chip(page, 'exam').hover();
    await chip(page, 'exam').getByTestId('tag-pin').click();
    await page.reload();
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await openPanel(page);
    await expect(chip(page, 'exam').getByTestId('tag-pin')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('[data-testid="pin-edge"]')).toHaveCount(0);
  });
});

test.describe('syntax help', () => {
  test('explains #tag and -#tag with a tag of the deck, only in a tagged deck', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('search-options').click();
    await expect(page.getByTestId('syntax-tag').locator('code').first()).toHaveText('#task');
    await expect(page.getByTestId('syntax-tag-out').locator('code')).toHaveText('-#task');
    await openDeck(page, 'deck.pdf');
    await page.getByTestId('search-options').click();
    await expect(page.getByTestId('search-panel')).toBeVisible();
    await expect(page.getByTestId('syntax-tag')).toHaveCount(0);
    await expect(page.getByTestId('syntax-tag-out')).toHaveCount(0);
  });
});

test.describe('no tags, no difference', () => {
  /** A screenshot of the viewer once all slide text is read and all previews are drawn. */
  const settled = async (page: Page) => {
    await expect(page.getByTestId('search-status')).toHaveText('');
    await expect(page.locator('canvas.preview:not([data-ready])')).toHaveCount(0);
    return page.locator('sectile-viewer').screenshot({ animations: 'disabled' });
  };

  test('a deck without tags shows no button, panel or list, also with # typed', async ({ page }) => {
    await openDeck(page, 'deck.pdf');
    await settled(page);
    await expect(page.getByTestId('tags-toggle')).toHaveCount(0);
    await expect(page.getByTestId('tag-panel')).toHaveCount(0);
    await expect(search(page)).not.toHaveAttribute('role', 'combobox');
    await search(page).click();
    await page.keyboard.type('#');
    await expect(page.getByTestId('tag-list')).toHaveCount(0);
    // A hash word is searched as a word.
    await search(page).fill('#grading');
    await expect(page.getByTestId('search-status')).toHaveText('2 of 54');
  });

  test('broken records show the deck as without tags, without an error', async ({ page }) => {
    await openDeck(page, 'deck.pdf');
    const plain = await settled(page);
    for (const file of ['tags-broken.pdf', 'tags-v2.pdf']) {
      await openDeck(page, file);
      await expect(page.locator('[role="alert"]')).toHaveCount(0);
      await expect(page.getByTestId('tags-toggle')).toHaveCount(0);
      expect((await settled(page)).equals(plain), file).toBe(true);
    }
  });
});

test.describe('the search box keeps its room', () => {
  /** Room for typed words in the search field, with a query typed and the slide text read. */
  const room = async (page: Page, file: string, width: number) => {
    await page.setViewportSize({ width, height: 800 });
    await openDeck(page, file);
    await search(page).fill('grading anchor');
    await expect(page.getByTestId('search-status')).toHaveText(/^\d+( of |\/)54$/, { timeout: 15000 });
    const bar = await page.locator('.bar').evaluate((node) => node.scrollWidth - node.clientWidth);
    expect(bar).toBe(0);
    return search(page).evaluate((input) => {
      const style = getComputedStyle(input);
      return input.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    });
  };

  for (const width of [390, 640, 768, 1280]) {
    test(`at ${width} pixels every search box leaves the typed words room, with tags or without`, async ({ page }) => {
      for (const file of ['deck.pdf', 'tags.pdf']) expect(await room(page, file, width), file).toBeGreaterThanOrEqual(36);
    });
  }
});

test.describe('tags given from outside the PDF', () => {
  const tagsOf = (page: Page) => page.evaluate(() => document.querySelector('sectile-viewer')!.model!.frames.map((frame) => frame.tags.join(' ')));

  test('a PDF without tags has no tag button and no way to add tags; `pageTags` gives it tags to filter by', async ({ page }) => {
    await openDeck(page, 'plain.pdf');
    await expect(page.getByTestId('tags-toggle')).toHaveCount(0);
    await page.evaluate(() => { document.querySelector('sectile-viewer')!.pageTags = [{ name: 'Worked example', pages: [0, 2] }, { name: 'Lab', pages: [4] }]; });
    await expect.poll(() => tagsOf(page)).toEqual(['worked-example', '', 'worked-example', '', 'lab']);
    await openPanel(page);
    await expect(page.getByTestId('tag-chip')).toHaveText([/Worked example\s*2/, /Lab\s*1/]);
    // Reading only: nothing leads into making tags.
    await expect(page.getByTestId('tags-edit')).toHaveCount(0);
    await expect(page.getByTestId('tags-none')).toHaveCount(0);
    await chip(page, 'worked-example').locator('.facet-main').click();
    await expect(search(page)).toHaveValue('#worked-example');
    await expect(page.locator('.thumb')).toHaveCount(2);
    // Taken away again, the button goes with them.
    await search(page).fill('');
    await page.evaluate(() => { document.querySelector('sectile-viewer')!.pageTags = null; });
    await expect(page.getByTestId('tags-toggle')).toHaveCount(0);
    await expect.poll(() => tagsOf(page)).toEqual(['', '', '', '', '']);
  });

  test('they add to the tags of the PDF: a tag of the same key is that tag, under the name the PDF gives it', async ({ page }) => {
    await openDeck(page);
    const before = Number(await (async () => { await openPanel(page); return count(page, 'grapnel').textContent(); })());
    await page.evaluate(() => { document.querySelector('sectile-viewer')!.pageTags = [{ name: 'GRAPNEL', pages: [0] }, { name: 'Recap', pages: [0, 1] }]; });
    await expect(count(page, 'grapnel')).toHaveText(String(before + 1));
    await expect(chip(page, 'grapnel').locator('.facet-label')).toHaveText('Grapnel');
    await expect(count(page, 'recap')).toHaveText('2');
    // The place and the headings stay as they were.
    expect(await page.evaluate(() => document.querySelector('sectile-viewer')!.model!.headings.length)).toBeGreaterThan(3);
  });

  test('tag lines of a sections file beside the PDF tag its pages and leave its headings alone', async ({ page }) => {
    await page.route('**/plain.sections.txt', (route) => route.fulfill({ contentType: 'text/plain', body: 'sectile: 1\nfile: plain.pdf\npages: 5\ntag Worked example: 1, 3-4\n' }));
    await openDeck(page, 'plain.pdf');
    await expect.poll(() => tagsOf(page)).toEqual(['worked-example', '', 'worked-example', 'worked-example', '']);
    await expect(page.getByTestId('tags-toggle')).toBeVisible();
    expect(await page.evaluate(() => document.querySelector('sectile-viewer')!.model!.headings.length)).toBe(0);
    await expect(page.getByTestId('note')).toBeHidden();
  });
});

test.describe('an extension that makes tags', () => {
  test.use({ hasTouch: true });

  test('a plain object says that tags can be added, draws at the foot of the panel, and lets a tap select', async ({ page }) => {
    await openDeck(page, 'plain.pdf');
    await expect(page.getByTestId('tags-toggle')).toHaveCount(0);
    await page.evaluate(() => {
      const viewer = document.querySelector('sectile-viewer')!;
      const state = { on: false, ctx: null as null | { restructure(source: number, change: { tags: { name: string; pages: number[] }[] }): void; refresh(): void } };
      viewer.use({
        id: 'maker',
        setup(ctx) { state.ctx = ctx; },
        tapSelects: () => state.on,
        tags: {
          adds: true,
          all: () => state.on,
          foot(host) {
            if (host.firstChild) return;
            const button = document.createElement('button');
            button.textContent = 'Make a tag';
            button.addEventListener('click', () => {
              state.on = true;
              state.ctx!.restructure(0, { tags: [{ name: 'Made', pages: [1, 2] }] });
              state.ctx!.refresh();
            });
            host.append(button);
          },
        },
      });
    });
    // The button stands in a PDF without tags, and the panel says that there are none.
    await page.getByTestId('tags-toggle').tap();
    await expect(page.getByTestId('tags-none')).toHaveText('No tags yet.');
    await page.getByRole('button', { name: 'Make a tag' }).tap();
    // What stands at the foot leads out of the panel.
    await expect(panel(page)).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => document.querySelector('sectile-viewer')!.model!.frames.map((frame) => frame.tags.join(' ')))).toEqual(['', 'made', 'made', '', '']);
    expect(await page.evaluate(() => document.querySelector('sectile-viewer')!.pageTags)).toEqual([{ name: 'Made', pages: [1, 2] }]);
    // Every tag shows its edge, pinned or not, and a tap selects.
    await expect(page.getByTestId('pin-edge')).toHaveCount(2);
    await page.locator('.thumb').nth(0).tap();
    await page.locator('.thumb').nth(3).tap();
    await expect(page.locator('sectile-lightbox dialog')).toBeHidden();
    expect(await page.evaluate(() => document.querySelector('sectile-viewer')!.selection)).toBe('1, 4');
  });
});
