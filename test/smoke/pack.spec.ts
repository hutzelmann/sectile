import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { expect, test } from '@playwright/test';

const repo = fileURLToPath(new URL('../..', import.meta.url));
const port = 4175;

/** Unpacks a zip written by `sectile pack` (stored or deflated entries). */
function unzip(bytes: Buffer, target: string): string[] {
  const names: string[] = [];
  const end = bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = bytes.readUInt16LE(end + 10);
  let at = bytes.readUInt32LE(end + 16);
  for (let i = 0; i < count; i++) {
    const method = bytes.readUInt16LE(at + 10);
    const size = bytes.readUInt32LE(at + 20);
    const nameLength = bytes.readUInt16LE(at + 28);
    const local = bytes.readUInt32LE(at + 42);
    const name = bytes.subarray(at + 46, at + 46 + nameLength).toString('utf8');
    const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
    const body = bytes.subarray(start, start + size);
    const file = join(target, name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, method === 8 ? inflateRawSync(body) : body);
    names.push(name);
    at += 46 + nameLength + bytes.readUInt16LE(at + 30) + bytes.readUInt16LE(at + 32);
  }
  return names;
}

test.describe('sectile pack', () => {
  // One worker: the block starts its own server on a fixed port.
  test.describe.configure({ mode: 'serial' });
  let work: string;
  let server: ChildProcess;

  test.beforeAll(async () => {
    work = mkdtempSync(join(tmpdir(), 'sectile-pack-'));
    const source = join(repo, 'test/fixtures/out/small.pdf');
    const before = readFileSync(source);
    execFileSync('node', [join(repo, 'bin/sectile.mjs'), 'pack', source, join(repo, 'test/fixtures/out/sheet.pdf'),
      '-o', join(work, 'out.zip')]);
    expect(readFileSync(source).equals(before)).toBe(true);

    const names = unzip(readFileSync(join(work, 'out.zip')), join(work, 'site'));
    expect(names).toEqual(expect.arrayContaining(['index.html', 'page.js', 'sectile.js', 'pdf.worker.js', 'LICENSES.txt', 'deck.pdf', 'sheet.pdf']));
    expect(readFileSync(join(work, 'site/deck.pdf')).equals(before)).toBe(true);
    // Hosts such as Moodle serve ".mjs" as text; the folder must not need one.
    expect(names.filter((name) => name.endsWith('.mjs'))).toEqual([]);

    server = spawn('node', [join(repo, 'test/serve.mjs'), String(port), '--only', join(work, 'site')]);
    await new Promise<void>((resolve, reject) => {
      server.stdout!.once('data', () => resolve());
      server.once('exit', (code) => reject(new Error(`test server exited with code ${code}`)));
    });
  });

  test.afterAll(() => {
    server?.kill();
    if (work) rmSync(work, { recursive: true, force: true });
  });

  test('takes the sections files along, under the names the PDFs get', async ({ page }) => {
    const folder = join(work, 'sections');
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'lecture.pdf'), readFileSync(join(repo, 'test/fixtures/out/flat-deck.pdf')));
    const text = readFileSync(join(repo, 'test/fixtures/static/flat-deck.sections.txt'), 'utf8').replace('flat-deck.pdf', 'lecture.pdf');
    writeFileSync(join(folder, 'lecture.sections.txt'), text);
    writeFileSync(join(folder, 'sections.txt'), text);
    execFileSync('node', [join(repo, 'bin/sectile.mjs'), 'pack', join(folder, 'lecture.pdf'), '-o', join(folder, 'out.zip')]);
    const names = unzip(readFileSync(join(folder, 'out.zip')), join(work, 'site/packed'));
    expect(names).toEqual(expect.arrayContaining(['deck.pdf', 'deck.sections.txt', 'sections.txt']));
    expect(readFileSync(join(work, 'site/packed/sections.txt'), 'utf8')).toContain('file: deck.pdf');
    await page.goto(`http://127.0.0.1:${port}/packed/`);
    await expect(page.getByTestId('toc-toggle')).not.toHaveAttribute('data-missing');
    await page.getByTestId('toc-toggle').click();
    await expect(page.getByTestId('toc').locator('.toc-entry.rank-1')).toHaveCount(4);
  });

  test('the unpacked zip shows the deck', async ({ page }) => {
    await page.goto(`http://127.0.0.1:${port}/`);
    await expect(page).toHaveTitle('Small Deck');
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await expect(page.locator('.tile .label').first()).toHaveText('a');
    await page.goto(`http://127.0.0.1:${port}/?file=sheet.pdf`);
    await expect(page).toHaveTitle('Exercise Sheets');
  });

  test('without options the PDF is deck.pdf, keyed by its SHA-256, with no link back', async ({ page }) => {
    const html = readFileSync(join(work, 'site/index.html'), 'utf8');
    const config = JSON.parse(/<script type="application\/json" id="sectile-pack">(.*?)<\/script>/.exec(html)![1]);
    const sha = createHash('sha256').update(readFileSync(join(repo, 'test/fixtures/out/small.pdf'))).digest('hex');
    expect(config).toEqual({ file: 'deck.pdf', keys: { 'deck.pdf': sha, 'sheet.pdf': expect.stringMatching(/^[0-9a-f]{64}$/) } });
    await page.goto(`http://127.0.0.1:${port}/`);
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    expect(await page.locator('sectile-viewer').evaluate((viewer) => (viewer as unknown as { cacheKey: string }).cacheKey)).toBe(sha);
    await expect(page.locator('sectile-viewer > a[slot="toolbar-start"]')).toHaveCount(0);
    // Published for reading: the contents give page labels, not numbers of slides.
    expect(await page.locator('sectile-viewer').evaluate((viewer) => (viewer as unknown as { tocNumbers: string }).tocNumbers)).toBe('pages');
  });

  test('--keep-name, --back and --json: the PDF keeps its name, a link leads back, the report names it all', async ({ page }) => {
    const source = join(repo, 'test/fixtures/out/small.pdf');
    const site = join(work, 'kept');
    const report = JSON.parse(execFileSync('node', [join(repo, 'bin/sectile.mjs'), 'pack', source, '--keep-name',
      '--back', 'https://moodle.example.org/course/view.php?id=7&x=<b>', '--back-label', 'Course', '--json',
      '-o', join(work, 'kept.zip')], { encoding: 'utf8' }));
    const bytes = readFileSync(join(work, 'kept.zip'));
    const sha = createHash('sha256').update(readFileSync(source)).digest('hex');
    expect(report).toMatchObject({
      zip: join(work, 'kept.zip'), bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'),
      pdf: { name: 'small.pdf', sha256: sha, bytes: readFileSync(source).length },
      sectile: expect.stringMatching(/^\d+\.\d+\.\d+/), viewer: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
    const names = unzip(bytes, site);
    expect(report.files).toBe(names.length);
    expect(names).toContain('small.pdf');
    expect(names).not.toContain('deck.pdf');
    const html = readFileSync(join(site, 'index.html'), 'utf8');
    // "<" in the configuration cannot close its script element.
    expect(html).not.toContain('<b>');
    expect(html).toContain('The slides are in the file small.pdf beside this page.');

    // The same viewer gives the same viewer hash, whatever PDF is packed.
    const other = JSON.parse(execFileSync('node', [join(repo, 'bin/sectile.mjs'), 'pack',
      join(repo, 'test/fixtures/out/sheet.pdf'), '--json', '-o', join(work, 'other.zip')], { encoding: 'utf8' }));
    expect(other.viewer).toBe(report.viewer);

    const kept = spawn('node', [join(repo, 'test/serve.mjs'), String(port + 1), '--only', site]);
    try {
      await new Promise<void>((resolve, reject) => {
        kept.stdout!.once('data', () => resolve());
        kept.once('exit', (code) => reject(new Error(`test server exited with code ${code}`)));
      });
      await page.goto(`http://127.0.0.1:${port + 1}/`);
      await expect(page).toHaveTitle('Small Deck');
      await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
      expect(await page.locator('sectile-viewer').evaluate((viewer) => (viewer as unknown as { cacheKey: string }).cacheKey)).toBe(sha);
      const back = page.locator('sectile-viewer > a[slot="toolbar-start"]');
      await expect(back).toBeVisible();
      await expect(back).toHaveAttribute('href', 'https://moodle.example.org/course/view.php?id=7&x=<b>');
      await expect(back).toHaveAccessibleName('Course');
      // Students download the PDF under its own name.
      await expect(page.getByTestId('download')).toHaveAttribute('href', /(^|\/)small\.pdf$/);
    } finally {
      kept.kill();
    }
  });

  test('--outside: a framed page offers the way out instead of the link back', async ({ page }) => {
    const site = join(work, 'outside');
    execFileSync('node', [join(repo, 'bin/sectile.mjs'), 'pack', join(repo, 'test/fixtures/out/small.pdf'),
      '--back', 'https://moodle.example.org/course/view.php?id=7', '--back-label', 'Course',
      '--outside', 'https://moodle.example.org/mod/resource/view.php?id=9', '-o', join(work, 'outside.zip')]);
    unzip(readFileSync(join(work, 'outside.zip')), site);
    // A host page that frames the viewer, as the Moodle app does with an HTML resource.
    writeFileSync(join(site, 'frame.html'), '<!doctype html><iframe src="index.html" style="width:760px;height:600px"></iframe>');
    const served = spawn('node', [join(repo, 'test/serve.mjs'), String(port + 2), '--only', site]);
    try {
      await new Promise<void>((resolve, reject) => {
        served.stdout!.once('data', () => resolve());
        served.once('exit', (code) => reject(new Error(`test server exited with code ${code}`)));
      });
      // On its own: the link back, no way out.
      await page.goto(`http://127.0.0.1:${port + 2}/index.html`);
      const alone = page.locator('sectile-viewer > a[slot="toolbar-start"]');
      await expect(alone).toHaveCount(1);
      await expect(alone).toHaveAttribute('href', 'https://moodle.example.org/course/view.php?id=7');
      await expect(alone).toHaveAccessibleName('Course');

      // In a frame: the way out only, opening outside the frame.
      await page.goto(`http://127.0.0.1:${port + 2}/frame.html`);
      const frame = page.frameLocator('iframe');
      await expect(frame.locator('canvas.preview[data-ready]').first()).toBeVisible();
      const out = frame.locator('sectile-viewer > a[slot="toolbar-start"]');
      await expect(out).toHaveCount(1);
      await expect(out).toHaveAttribute('href', 'https://moodle.example.org/mod/resource/view.php?id=9');
      await expect(out).toHaveAttribute('target', '_system');
      await expect(out).toHaveAccessibleName('Open in browser');
      await expect(out).toBeVisible();
    } finally {
      served.kill();
    }
  });

  test('refuses a link out that is no web address', () => {
    expect(() => execFileSync('node', [join(repo, 'bin/sectile.mjs'), 'pack', join(repo, 'test/fixtures/out/small.pdf'),
      '--outside', 'javascript:alert(1)', '-o', join(work, 'bad-out.zip')], { stdio: 'pipe' })).toThrow(/http or https/);
  });

  test('refuses a link back that is no web address', () => {
    expect(() => execFileSync('node', [join(repo, 'bin/sectile.mjs'), 'pack', join(repo, 'test/fixtures/out/small.pdf'),
      '--back', 'javascript:alert(1)', '-o', join(work, 'bad.zip')], { stdio: 'pipe' })).toThrow(/http or https/);
  });

  test('refuses to overwrite a PDF it was given', () => {
    const copy = join(work, 'copy.pdf');
    const bytes = readFileSync(join(repo, 'test/fixtures/out/small.pdf'));
    writeFileSync(copy, bytes);
    expect(() => execFileSync('node', [join(repo, 'bin/sectile.mjs'), 'pack', copy, '-o', copy], { stdio: 'pipe' }))
      .toThrow(/would be overwritten/);
    expect(readFileSync(copy).equals(bytes)).toBe(true);
  });

  test('refuses what is not a PDF', () => {
    expect(() => execFileSync('node', [join(repo, 'bin/sectile.mjs'), 'pack', join(repo, 'package.json')],
      { stdio: 'pipe' })).toThrow(/not a PDF file/);
  });
});
