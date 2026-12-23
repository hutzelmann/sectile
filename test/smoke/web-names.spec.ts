import { readFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { asFile, card, deckSelect, fixture, open, test } from './web-helpers.js';

// What a PDF is called on the page: a name is never cut so that it says something else.

const as = (name: string, of: string) => asFile(name, readFileSync(fixture(of)));
const EXAM = 'Klausur Databases_ohne_Musterloesung.pdf';

test.describe('names of files', () => {
  test.beforeEach(({ page }) => open(page));

  test('a file that shares nothing with another keeps its whole name', async ({ page }) => {
    await page.getByTestId('picker').setInputFiles([as(EXAM, 'plain.pdf'), as('other_thing.pdf', 'article.pdf')]);
    await expect(card(page, EXAM).locator('.label')).toHaveText(EXAM);
    await expect(card(page, 'other_thing.pdf').locator('.label')).toHaveText('other_thing.pdf');
    await expect(page.getByRole('heading', { level: 2 })).toHaveCount(0);
  });

  test('the list in the toolbar names a tail with what it belongs to', async ({ page }) => {
    await page.getByTestId('picker').setInputFiles([as(EXAM, 'plain.pdf'), as('Klausur Databases_2019.pdf', 'article.pdf')]);
    await card(page, EXAM).click();
    await expect(deckSelect(page).locator('option:checked')).toHaveText('Ohne Musterloesung · Klausur Databases');
    await expect(deckSelect(page).locator('option')).toHaveText(
      ['2019 · Klausur Databases', 'Ohne Musterloesung · Klausur Databases']);
  });
});
