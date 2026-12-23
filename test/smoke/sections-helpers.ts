import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { blockFor, outlineOf, parseSections } from '../../src/core/sections.js';

export const sectionsText = (name: string): string =>
  readFileSync(new URL(`../fixtures/static/${name}.sections.txt`, import.meta.url), 'utf8');

export const cards = (page: Page) => page.locator('sectile-viewer [data-frame]');

/** Opens a PDF and waits until its headings are read. */
export async function open(page: Page, file: string, beside = false): Promise<void> {
  // The fixtures' sections files lie beside their PDFs: most tests are about a PDF without one.
  if (!beside) await page.route(/sections\.txt$/, (route) => route.fulfill({ status: 404 }));
  await page.goto(`./?file=${file}`);
  await expect(cards(page).first()).toBeVisible();
}

/** The outline of the only block of a fixture text. */
export function outlineFrom(name: string, pdf: string, pages: number) {
  const chosen = blockFor(parseSections(sectionsText(name)), { name: pdf, pages });
  if (!chosen.block) throw new Error(chosen.why);
  return outlineOf(chosen.block, { pages, slides: pages }).items;
}
