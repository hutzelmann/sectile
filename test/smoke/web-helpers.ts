/* Shared by the web tests. */
import { fileURLToPath } from 'node:url';
import { expect, test as base, type Page } from '@playwright/test';

export const fixture = (name: string) => fileURLToPath(new URL(`../fixtures/${name === 'locked.pdf' ? 'static' : 'out'}/${name}`, import.meta.url));

/** A file as the picker gives it, under any name. */
export const asFile = (name: string, content: string | Buffer, mimeType = 'application/pdf') =>
  ({ name, mimeType, buffer: Buffer.from(content) });

/** The three PDFs of the normal case: two parts of a talk with one bookmark per page, and one with nothing. */
export const TALK = ['talk_part1.pdf', 'talk_part2.pdf', 'plain.pdf'];

export const card = (page: Page, name: string) => page.locator(`[data-testid="card"][data-name="${name}"]`);

export const cards = (page: Page) => page.getByTestId('card');

export const status = (page: Page) => page.getByTestId('status');

export async function open(page: Page): Promise<void> {
  await page.goto('./sectile/');
}

/** Gives files to the page through its picker. */
export async function pick(page: Page, ...names: string[]): Promise<void> {
  await page.getByTestId('picker').setInputFiles(names.map(fixture));
}

/** Opens the only PDF of the list with the button that stands for it. */
export async function openOnly(page: Page): Promise<void> {
  await page.getByTestId('open-only').click();
}

/** Gives one PDF to the empty page and opens it: adding alone opens nothing. */
export async function pickOpen(page: Page, name: string): Promise<void> {
  await pick(page, name);
  await openOnly(page);
}

/** In the dialog that first offers both ways to sections: "With AI", which leads to the steps. */
export async function withAI(page: Page): Promise<void> {
  await page.locator('sectile-viewer:not([hidden])').getByTestId('way-ai').click();
}

/** Waits until every card has its first page. */
export async function covered(page: Page, count: number): Promise<void> {
  await expect(page.locator('[data-testid="card"] canvas')).toHaveCount(count, { timeout: 20000 });
}

/**
 * Takes what the list suggests, as a reader does with one press each: PDFs whose names say that
 * they belong together become a group. Adding PDFs makes no group by itself. `count`: how many
 * suggestions to take, the first one each time.
 */
export async function group(page: Page, count = 1): Promise<void> {
  const groups = page.getByTestId('lecture');
  for (let taken = 0; taken < count; taken++) {
    const before = await groups.count();
    await page.getByTestId('group-these').first().click();
    await expect(groups).toHaveCount(before + 1);
  }
}

/**
 * Every test of the web page: no console error, and nothing that trips its policy. A test that
 * trips it on purpose empties both lists.
 */
export const test = base.extend<{ errors: string[]; violations: string[] }>({
  errors: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    await use(errors);
    expect(errors).toEqual([]);
  }, { auto: true }],
  violations: [async ({ page }, use) => {
    const violations: string[] = [];
    await page.exposeFunction('__violation', (what: string) => violations.push(what));
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (event) => {
        (window as unknown as { __violation(what: string): void }).__violation(`${event.violatedDirective} ${event.blockedURI}`);
      });
    });
    await use(violations);
    expect(violations).toEqual([]);
  }, { auto: true }],
});

/** The viewer shown. Others may be kept beside it, hidden, for when their PDF is opened again. */
const SHOWN = 'sectile-viewer:not([hidden])';
export const viewer = (page: Page) => page.locator(SHOWN);
/** The viewers kept hidden. */
export const keptViewers = (page: Page) => page.locator('sectile-viewer[hidden]');

const previews = (page: Page) => page.locator(`${SHOWN} canvas.preview[data-ready]`);

/** The button in the toolbar that names what is open; behind it the tree of everything there is. */
export const deckSelect = (page: Page) => page.getByTestId('deck-select');
/** The PDFs of the tree, by what each is called there. */
export const treePdfs = (page: Page) => page.locator('[data-testid="deck-tree"] li li .where-text');
/** Everything the tree opens: the groups as wholes and the PDFs. */
export const treeAll = (page: Page) => page.locator('[data-testid="deck-tree"] [data-open] .where-text');
/** What is open, as the tree marks it. */
export const treeChosen = (page: Page) => page.locator('[data-testid="deck-tree"] [aria-current="true"] .where-text');
export const treeGroups = (page: Page) => page.locator('[data-testid="deck-tree"] .where-group');

/** Chooses a PDF in the toolbar's tree by its file name. */
export async function choose(page: Page, name: string): Promise<void> {
  await deckSelect(page).click();
  await page.locator(`[data-testid="deck-tree"] [data-name="${name}"]`).click();
}

export async function shown(page: Page, name: string): Promise<void> {
  await expect(page.locator('#deck-title')).toHaveText(name);
  await expect(previews(page).first()).toBeVisible();
  await expect(viewer(page)).toHaveCount(1);
}

/** Removes a PDF from the list: through the menu of its card, or by its button where there is nothing to arrange. */
export async function removeCard(page: Page, name: string): Promise<void> {
  const item = page.locator('#shelves li', { has: page.locator(`[data-name="${name}"]`) });
  // The list comes back a moment after "All PDFs" is pressed: counted before that, the menu would seem missing.
  await expect(item).toBeVisible();
  if (await item.getByTestId('move').count() > 0) await item.getByTestId('move').click();
  await item.getByTestId('remove').click();
}
