import { expect, test, type Page } from '@playwright/test';

// Names that repeat, on repeats-deck.pdf: one bookmark per page and no sections; pages 5 to 8
// print "Kneading" and each shows something else, pages 10 to 12 are steps under "Resting".
// (openspec/specs/slide-grid: A title is said once)

type Entry = { title: string; page: number; children: Entry[] };
type Viewer = HTMLElement & { outline: Entry[] | null; search(query: string): void };

const tile = (page: Page, label: string) => page.locator(`.tile[data-label="${label}"]`);
const title = (page: Page, label: string) => tile(page, label).locator('.title');

async function open(page: Page): Promise<void> {
  await page.goto('./?file=repeats-deck.pdf');
  await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
}

test.describe('names that repeat', () => {
  test('are said once in a run of slides, and every slide stays (scenario: A run of one title)', async ({ page }) => {
    await open(page);
    await expect(page.locator('.tile')).toHaveCount(29);
    await expect(title(page, '5')).toHaveText('Kneading');
    await expect(title(page, '5')).not.toHaveClass(/again/);
    for (const label of ['6', '7', '8']) {
      // Said again it stands quietly: no page looks nameless.
      await expect(title(page, label)).toHaveText('Kneading');
      await expect(title(page, label)).toHaveClass(/again/);
      await expect(tile(page, label).locator('.thumb')).toHaveAttribute('title', 'Kneading');
      await expect(tile(page, label).locator('.thumb')).toHaveAttribute('aria-label', `Slide ${label}: Kneading`);
    }
    await expect(title(page, '9')).toHaveText('Why does the dough rise and what does the yeast need for it?');
  });

  test('are said again where the slide before is not shown (scenario: Under a search)', async ({ page }) => {
    await open(page);
    await page.evaluate(() => (document.querySelector('sectile-viewer') as Viewer).search('window'));
    await expect(page.locator('.tile')).toHaveCount(1);
    await expect(title(page, '7')).toHaveText('Kneading');
  });

  test('show the added words first, and a heading is not repeated by its first slide (scenario: Added words)', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      const slide = (text: string, at: number): Entry => ({ title: text, page: at - 1, children: [] });
      const run = (text: string, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => slide(text, from + i));
      (document.querySelector('sectile-viewer') as Viewer).outline = [
        slide('Bread at Home', 1), slide('Agenda', 2),
        { title: 'Dough', page: 2, children: [
          slide('Ingredients', 4),
          { title: 'Kneading', page: 4, children: [
            slide('Kneading | by hand', 5), slide('Kneading | with a machine', 6), slide('Kneading', 7), slide('Kneading | common mistakes', 8),
          ] },
          { title: 'Rising and resting', page: 8, children: [slide('Why does the dough rise?', 9), ...run('Resting', 10, 12)] },
          slide('Summary', 13),
        ] },
        { title: 'Baking', page: 13, children: [
          slide('The oven | heat', 15), slide('The oven | steam', 16), slide('The oven | colour', 17),
          slide('Scoring', 18), slide('Is it done?', 19), slide('Cooling', 20), slide('Summary', 21),
        ] },
        { title: 'Keeping', page: 21, children: [...run('Storage', 23, 25), ...run('Sourdough', 26, 27), slide('Summary', 28)] },
        slide('Questions', 29),
      ];
    });
    await expect(title(page, '5')).toHaveText('by hand');
    await expect(title(page, '6')).toHaveText('with a machine');
    await expect(title(page, '7')).toHaveText('Kneading');
    await expect(title(page, '7')).toHaveClass(/again/);
    await expect(title(page, '8')).toHaveText('common mistakes');
    await expect(tile(page, '6').locator('.thumb')).toHaveAttribute('title', 'Kneading | with a machine');
    await expect(title(page, '10')).toHaveText('Resting');
    await expect(title(page, '11')).toHaveText('Resting');
    await expect(title(page, '11')).toHaveClass(/again/);
    await expect(title(page, '15')).toHaveText('heat – The oven');
    await expect(title(page, '16')).toHaveText('steam');
    await expect(title(page, '18')).toHaveText('Scoring');
  });
});
