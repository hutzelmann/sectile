// Opens a resource's view URL in headless Chromium as the student and prints
// the probe page's log, console errors, started workers and PDF range requests.
//   node test/moodle/probe/browser.mjs [view URL]
// If the Playwright browser build is missing, point PROBE_CHROMIUM at any
// Chromium / chrome-headless-shell executable.
import { chromium } from 'playwright';

const view = process.argv[2] ?? 'http://localhost:8088/mod/resource/view.php?id=2';
const base = new URL(view).origin;
const short = (url) => url.replace(/.*\/content\/\d+\//, '');

const browser = await chromium.launch({ executablePath: process.env.PROBE_CHROMIUM || undefined });
const page = await (await browser.newContext()).newPage();
await page.goto(`${base}/login/index.php`);
await page.fill('#username', 'student');
await page.fill('#password', 'Sectile-test1!');
await Promise.all([page.waitForURL(/\/my\//), page.click('#loginbtn')]);

const responses = [];
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') console.log(`[console.${m.type()}] ${m.text()}`);
});
page.on('pageerror', (e) => console.log(`[pageerror] ${e.message}`));
page.on('worker', (w) => console.log(`[worker started] ${short(w.url())}`));
page.on('response', (r) => responses.push({ url: short(r.url()), status: r.status(), range: r.request().headers().range }));

await page.goto(view);
console.log(`final URL: ${page.url()}`);
await page
  .waitForFunction(() => document.getElementById('log')?.textContent.includes('DONE'), null, { timeout: 60000 })
  .catch(() => console.log('TIMEOUT: probe page did not finish'));
console.log(await page.locator('#log').textContent());
console.log(`svg <img> naturalWidth: ${await page.evaluate(() => document.getElementById('svg').naturalWidth)}`);

const pdf = responses.filter((r) => r.url === 'deck.pdf');
const count = (status) => pdf.filter((r) => r.status === status).length;
console.log(`deck.pdf: ${count(200)}x 200, ${count(206)}x 206; ranges: ${pdf.filter((r) => r.range).map((r) => r.range.replace('bytes=', '')).join(' ')}`);
console.log(`failed responses: ${JSON.stringify(responses.filter((r) => r.status >= 400))}`);
await browser.close();
