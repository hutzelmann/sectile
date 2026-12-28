// Takes the pictures of the documentation from the built viewer showing the showcase deck.
// Usage: node scripts/picture.mjs [folder]   (default: docs/images; run "npm run build" first)
// Writes overview.jpg and overview-dark.jpg, at twice the size they are shown at.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { writePdf } from '../test/fixtures/pdfwriter.mjs';
import { showcaseDeck } from './showcase/deck.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = resolve(process.argv[2] ?? join(root, 'docs/images'));
const PORT = 4179;

/** The window, in CSS pixels, and the width of a preview in it. */
const VIEW = { width: Number(process.env.PICTURE_WIDTH ?? 1000), height: Number(process.env.PICTURE_HEIGHT ?? 724) };
const COLUMNS = Number(process.env.PICTURE_COLUMNS ?? 8);
const QUALITY = 80;

if (!existsSync(join(root, 'dist/standalone/sectile.js'))) {
  console.error('dist/standalone is missing: run "npm run build" first');
  process.exit(1);
}

const folder = mkdtempSync(join(tmpdir(), 'sectile-picture-'));
writeFileSync(join(folder, 'showcase.pdf'), writePdf(showcaseDeck()));
mkdirSync(out, { recursive: true });

const server = spawn(process.execPath, [join(root, 'test/serve.mjs'), String(PORT), folder], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((started) => server.stdout.once('data', started));

/** Waits until every preview the grid holds is drawn. */
const drawn = (page) => page.waitForFunction(() => {
  const previews = [...document.querySelector('sectile-viewer')?.shadowRoot?.querySelectorAll('canvas.preview') ?? []];
  return previews.length > 0 && previews.every((preview) => preview.hasAttribute('data-ready'));
});

const browser = await chromium.launch();
try {
  for (const [scheme, name] of [['light', 'overview.jpg'], ['dark', 'overview-dark.jpg']]) {
    const page = await browser.newPage({ viewport: VIEW, deviceScaleFactor: 2, colorScheme: scheme });
    await page.goto(`http://127.0.0.1:${PORT}/?file=showcase.pdf`);
    await drawn(page);
    await page.evaluate((columns) => document.querySelector('sectile-viewer').setZoom({ columns }), COLUMNS);
    await drawn(page);
    // Previews are drawn small first and sharp a moment later.
    await page.waitForTimeout(1500);
    // The grid takes the keyboard focus on loading: a picture shows no ring of it.
    await page.evaluate(() => {
      let at = document.activeElement;
      while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
      at?.blur();
    });
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(out, name), type: 'jpeg', quality: QUALITY });
    console.log(join(out, name));
    await page.close();
  }
} finally {
  await browser.close();
  server.kill();
  rmSync(folder, { recursive: true, force: true });
}
