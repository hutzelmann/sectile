import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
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
    expect(names).toEqual(expect.arrayContaining(['index.html', 'page.js', 'sectile.js', 'pdf.worker.js', 'deck.pdf', 'sheet.pdf']));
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

  test('the unpacked zip shows the deck', async ({ page }) => {
    await page.goto(`http://127.0.0.1:${port}/`);
    await expect(page).toHaveTitle('Small Deck');
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await expect(page.locator('.tile .label').first()).toHaveText('a');
    await page.goto(`http://127.0.0.1:${port}/?file=sheet.pdf`);
    await expect(page).toHaveTitle('Exercise Sheets');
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
