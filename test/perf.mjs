// Measures loading and scrolling of one deck in a real browser.
// Usage: node test/perf.mjs <url> [screenshot.png]
// Start the server first, e.g.: node test/serve.mjs 4173 <folder with PDFs>
// `node test/perf.mjs lecture` opens the four chapter PDFs of the fixtures as one overview.
import { chromium } from '@playwright/test';

const [given, shot] = process.argv.slice(2);
const CHAPTERS = ['Networks', 'Storage', 'Passages', 'Backups'];
const url = given === 'lecture'
  ? `http://localhost:4173/lecture.html?${CHAPTERS.map((name, i) => `pdf=Offshore-Sailings-${i + 1}-${name}.pdf`).join('&')}`
  : given;
if (!url) {
  console.error('usage: node test/perf.mjs <url> [screenshot.png]');
  process.exit(2);
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', (error) => console.log('pageerror', error.message));
page.on('console', (message) => {
  if (message.type() === 'error') console.log('console error', message.text().slice(0, 300));
});
let requests = 0;
let ranged = 0;
page.on('request', (request) => {
  requests++;
  if (request.headers().range) ranged++;
});

const inViewer = (fn) => `(${fn})(document.querySelector('sectile-viewer').shadowRoot)`;
const start = Date.now();
await page.goto(url);
await page.locator('sectile-viewer .row').first().waitFor();
console.log('first rows ms', Date.now() - start);
await page.locator('sectile-viewer canvas.preview[data-ready]').first().waitFor();
console.log('first preview ms', Date.now() - start);
await page.waitForFunction(inViewer((root) => {
  const all = [...root.querySelectorAll('.scroller canvas.preview')];
  const box = root.querySelector('.scroller').getBoundingClientRect();
  const visible = all.filter((c) => { const r = c.getBoundingClientRect(); return r.bottom > box.top && r.top < box.bottom; });
  return visible.length > 0 && visible.every((c) => c.dataset.ready);
}));
console.log('all visible previews ms', Date.now() - start, '| requests', requests, 'ranged', ranged);
await page.waitForFunction(
  inViewer((root) => root.querySelector('[data-testid=search-status]').textContent === ''), null, { timeout: 300000 });
console.log('slide text read ms', Date.now() - start);

const scroll = await page.evaluate(inViewer(async (root) => {
  const scroller = root.querySelector('.scroller');
  let frames = 0;
  let slow = 0;
  let worst = 0;
  let last = performance.now();
  const begin = last;
  await new Promise((done) => {
    const tick = () => {
      const now = performance.now();
      const gap = now - last;
      if (gap > 50) slow++;
      worst = Math.max(worst, gap);
      last = now;
      frames++;
      scroller.scrollTop += 80;
      if (now - begin < 4000) requestAnimationFrame(tick);
      else done();
    };
    requestAnimationFrame(tick);
  });
  return { frames, framesOver50ms: slow, worstFrameMs: Math.round(worst), scrolledTo: Math.round(scroller.scrollTop), of: scroller.scrollHeight };
}));
console.log('scrolling for 4 s', JSON.stringify(scroll));
await page.waitForTimeout(2000);
if (shot) await page.screenshot({ path: shot });
const heap = await page.evaluate(() => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null));
console.log('js heap MB', heap);
await browser.close();
