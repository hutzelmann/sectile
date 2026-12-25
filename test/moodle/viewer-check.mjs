// Opens an uploaded sectile folder in the local Moodle as the student and checks that the
// viewer works there: grid, previews, lightbox, search, deep link, second file.
//   node test/moodle/viewer-check.mjs <view URL> [chromium|firefox] [screenshot.png]
// Environment: SECTILE_THROTTLE=<Mbit/s> slows the network down (Chromium only, 40 ms latency);
// SECTILE_SECOND=<name.pdf> also opens a second file; SECTILE_QUERY=<words> sets the search.
import { chromium, firefox } from '@playwright/test';

const [view, engine = 'chromium', shot] = process.argv.slice(2);
if (!view) {
  console.error('usage: node test/moodle/viewer-check.mjs <view URL> [chromium|firefox] [screenshot.png]');
  process.exit(2);
}
const base = new URL(view).origin;
const short = (url) => url.replace(/.*\/content\/\d+\//, '');

const browser = await (engine === 'firefox' ? firefox : chromium).launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
// Moodle now and then answers "Invalid login" to the first attempt of a fresh session
// (seen in Firefox); a second attempt in the same session succeeds.
const onLoginPage = () => new URL(page.url()).pathname.startsWith('/login/');
for (let attempt = 1; attempt <= 3; attempt++) {
  await page.goto(`${base}/login/index.php`);
  await page.fill('#username', 'student');
  await page.fill('#password', 'Sectile-test1!');
  await page.click('#loginbtn');
  await page.waitForTimeout(300);
  for (let i = 0; i < 100 && onLoginPage() && !(await page.locator('#loginerrormessage').count()); i++) {
    await page.waitForTimeout(100);
  }
  if (!onLoginPage()) break;
  if (attempt === 3) throw new Error('login as student failed three times');
}

if (process.env.SECTILE_THROTTLE && engine !== 'firefox') {
  const bytesPerSecond = (Number(process.env.SECTILE_THROTTLE) * 1e6) / 8;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false, latency: 40, downloadThroughput: bytesPerSecond, uploadThroughput: bytesPerSecond / 4,
  });
  console.log(`network throttled to ${process.env.SECTILE_THROTTLE} Mbit/s, 40 ms latency`);
}

const problems = [];
const responses = [];
/** A sections file beside the PDF is optional: the page asks for it, and a 404 is the usual answer. */
const isSections = (url) => /(^|[/.])sections\.txt$/.test(url);
page.on('console', (m) => {
  // The browser's own line about such a 404 is no error of a script.
  if (m.type() !== 'error' || (m.text().startsWith('Failed to load resource') && isSections(m.location().url))) return;
  problems.push(`console: ${m.text().slice(0, 200)}`);
});
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
page.on('worker', (w) => console.log(`worker started: ${short(w.url())}`));
page.on('response', (r) => responses.push({ url: short(r.url()), status: r.status(), range: r.request().headers().range }));

const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`);
  if (!ok) process.exitCode = 1;
};

const start = Date.now();
await page.goto(view);
console.log(`final URL: ${page.url()}`);
await page.addInitScript(() => {
  document.addEventListener('ready', () => { window.__readyAt = performance.now(); });
});
await page.locator('sectile-viewer .row').first().waitFor({ timeout: 120000 });
const rowsAt = Date.now() - start;
await page.locator('sectile-viewer canvas.preview[data-ready]').first().waitFor({ timeout: 120000 });
const previewAt = Date.now() - start;
await page.locator('sectile-viewer .row.heading').first().waitFor({ timeout: 300000 });
const headingAt = Date.now() - start;
await page.waitForFunction(() => !document.querySelector('sectile-viewer').shadowRoot
  .querySelector('[data-testid=structure-pending]'), null, { timeout: 300000 });
const structureAt = Date.now() - start;
check('grid appears', true, `first tiles ${rowsAt} ms, first preview ${previewAt} ms, first heading ${headingAt} ms, ` +
  `all headings ${structureAt} ms after navigation`);
// The PDF shown by default: deck.pdf, or the name `pack --keep-name` wrote into index.html.
const pack = await page.evaluate(() => JSON.parse(document.getElementById('sectile-pack')?.textContent ?? '{}'));
const pdfName = pack.file ?? 'deck.pdf';
check('page title from the PDF', (await page.title()) !== pdfName, await page.title());

const pdf = responses.filter((r) => r.url === pdfName);
const partial = pdf.filter((r) => r.status === 206).length;
check('PDF fetched by range requests', partial > 0,
  `${pdf.filter((r) => r.status === 200).length}x 200, ${partial}x 206`);

// The size as Moodle reports it, on the download button and in "About this PDF".
const sized = /^Download PDF \(\d+(\.\d)? (kB|MB)\)$/;
await page.waitForFunction((pattern) => new RegExp(pattern).test(document.querySelector('sectile-viewer').shadowRoot
  .querySelector('[data-testid=download]')?.getAttribute('aria-label') ?? ''), sized.source, { timeout: 60000 }).catch(() => {});
const downloadName = await page.getByTestId('download').getAttribute('aria-label');
check('download button names the size', sized.test(downloadName), downloadName);
await page.getByTestId('info-toggle').click();
const infoSize = await page.getByTestId('info-size').textContent();
check('"About this PDF" gives the size', downloadName.includes(infoSize), infoSize);
await page.keyboard.press('Escape');

await page.locator('sectile-viewer .tile .thumb').nth(5).dblclick();
await page.waitForTimeout(100);
await page.locator('sectile-lightbox canvas[data-sharp="true"]').waitFor({ timeout: 30000 });
check('lightbox renders a slide', true, await page.getByTestId('lightbox-label').textContent());
check('address carries the slide after stepping', await (async () => {
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(300);
  return /#p=/.test(page.url());
})(), page.url().replace(/.*\//, ''));
await page.keyboard.press('Escape');

await page.waitForFunction(() => document.querySelector('sectile-viewer').shadowRoot
  .querySelector('[data-testid=search-status]').textContent === '', null, { timeout: 300000 });
console.log(`slide text read ${Date.now() - start} ms after navigation`);
const total = await page.evaluate(() => document.querySelector('sectile-viewer').model.frames.length);
await page.getByTestId('search').fill(process.env.SECTILE_QUERY ?? 'exam');
await page.waitForTimeout(600);
const status = await page.getByTestId('search-status').textContent();
check('search filters the grid', /^\d+ of \d+$/.test(status) && !status.startsWith(`${total} `), status);
await page.getByTestId('search').fill('');

if (pack.back) {
  const back = page.locator('sectile-viewer > a[slot="toolbar-start"]');
  check('link back in the toolbar', await back.isVisible() && (await back.getAttribute('href')) === pack.back.href,
    `${await back.getAttribute('aria-label')} -> ${await back.getAttribute('href')}`);
}
const key = pack.keys?.[pdfName];
if (key) {
  check('cache key is the PDF\'s SHA-256', await page.evaluate(() => document.querySelector('sectile-viewer').cacheKey) === key);
}
check('download keeps the PDF\'s name', (await page.getByTestId('download').getAttribute('href') ?? '').endsWith(pdfName),
  await page.getByTestId('download').getAttribute('href'));

const label = await page.locator('sectile-viewer .tile').nth(3).getAttribute('data-label');
await page.goto(`${page.url().replace(/#.*/, '')}#p=${label}`);
await page.reload();
await page.locator(`sectile-viewer .tile.marked[data-label="${label}"]`).waitFor({ timeout: 60000 });
check('deep link marks its slide after a reload', true, `#p=${label}`);
if (key) {
  // The first visit read the text of every slide; the second takes it from the browser's store.
  await page.waitForFunction(() => document.querySelector('sectile-viewer').shadowRoot
    .querySelector('[data-testid=search-status]').textContent === '', null, { timeout: 300000 });
  const readings = await page.evaluate(() => document.querySelector('sectile-viewer').readings);
  check('second visit takes the slide text from the browser store', readings.kept > 0 && readings.read === 0,
    JSON.stringify(readings));
}
if (shot) await page.screenshot({ path: shot });

if (process.env.SECTILE_SECOND) {
  await page.goto(`${page.url().replace(/[?#].*/, '')}?file=${process.env.SECTILE_SECOND}`);
  await page.locator('sectile-viewer canvas.preview[data-ready]').first().waitFor({ timeout: 60000 });
  check('second file through ?file=', true, await page.title());
}

const failed = responses.filter((r) => r.status >= 400 && !(r.status === 404 && isSections(r.url)));
check('no failed requests', failed.length === 0, JSON.stringify(failed).slice(0, 300));
check('no script errors', problems.length === 0, problems.join(' | ').slice(0, 400));
const types = [...new Set(responses.map((r) => r.url.replace(/\?.*/, '')).filter((u) => !u.startsWith('http')))];
console.log(`files requested from the folder: ${types.join(', ')}`);
await browser.close();
