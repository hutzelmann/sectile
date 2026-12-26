import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const repo = fileURLToPath(new URL('../..', import.meta.url));

const embed = (...args: string[]) =>
  execFileSync('node', [join(repo, 'bin/sectile.mjs'), 'embed', ...args], { encoding: 'utf8', stdio: 'pipe' });

/** Starts the test server for one folder on a port the system chooses; gives its address. */
async function serve(folder: string): Promise<{ server: ChildProcess; url: string }> {
  const server = spawn('node', [join(repo, 'test/serve.mjs'), '0', '--only', folder]);
  const url = await new Promise<string>((resolve, reject) => {
    server.stdout!.once('data', (line) => resolve(/http:\S+/.exec(String(line))![0]));
    server.once('exit', (code) => reject(new Error(`test server exited with code ${code}`)));
  });
  return { server, url };
}

test.describe('sectile embed', () => {
  let work: string;

  test.beforeEach(() => { work = mkdtempSync(join(tmpdir(), 'sectile-embed-')); });
  test.afterEach(() => rmSync(work, { recursive: true, force: true }));

  test('a page with the printed lines shows the deck, the viewer finding its files in the folder', async ({ page }) => {
    const site = join(work, 'site');
    mkdirSync(site);
    const out = embed(site);
    const lines = out.split('\n').filter((line) => line.startsWith('<'));
    expect(lines).toHaveLength(2);
    // A PDF with text that needs the character maps, which lie in the folder too.
    copyFileSync(join(repo, 'test/fixtures/out/cjk.pdf'), join(site, 'deck.pdf'));
    writeFileSync(join(site, 'index.html'), `<!doctype html><meta charset="utf-8"><title>A site</title>\n${lines.join('\n')}\n`
      + `<script type="module">
        import { marks } from './sectile/marks.js';
        import { changes } from './sectile/watch.js';
        document.body.dataset.extensions = typeof marks + ' ' + typeof changes;
      </script>\n`);
    const { server, url } = await serve(site);
    try {
      const requests: string[] = [];
      page.context().on('request', (request) => requests.push(new URL(request.url()).pathname));
      const failed: string[] = [];
      page.context().on('response', (response) => { if (response.status() >= 400 && !response.url().endsWith('favicon.ico')) failed.push(response.url()); });
      await page.goto(url);
      await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
      await page.getByRole('searchbox').fill('日本語の講義');
      await expect(page.getByTestId('search-status')).toHaveText('1 of 1');
      await expect(page.locator('body')).toHaveAttribute('data-extensions', 'function function');
      expect(requests).toContain('/sectile/pdf.worker.js');
      expect(requests.some((path) => path.startsWith('/sectile/cmaps/'))).toBe(true);
      expect(failed).toEqual([]);
    } finally {
      server.kill();
    }
  });

  test('holds the viewer, its extensions and the licences, and nothing of the standalone page', () => {
    embed(work);
    const built = readdirSync(join(repo, 'dist/standalone')).filter((name) => name !== 'index.html' && name !== 'page.js');
    expect(readdirSync(join(work, 'sectile')).sort()).toEqual([...built, 'sectile-embed.json'].sort());
    const licences = readFileSync(join(work, 'sectile/LICENSES.txt'), 'utf8');
    for (const words of ['sectile', 'PDF.js', 'Lit', 'MiniSearch', 'OpenJPEG', 'JBIG2', 'qcms']) expect(licences).toContain(words);
    for (const script of ['sectile.js', 'marks.js', 'edit.js', 'watch.js']) {
      expect(readFileSync(join(work, 'sectile', script), 'utf8').slice(0, 300)).toContain('LICENSES.txt');
    }
    // The same file goes with the web page.
    expect(readFileSync(join(repo, 'dist/site/LICENSES.txt'), 'utf8')).toBe(licences);
  });

  test('run again it updates its folder and keeps what others put there', () => {
    const first = JSON.parse(embed(work, '--json'));
    expect(first).toMatchObject({
      folder: join(work, 'sectile'), updated: false,
      sectile: expect.stringMatching(/^\d+\.\d+\.\d+/), viewer: expect.stringMatching(/^[0-9a-f]{64}$/),
      html: ['<script type="module" src="sectile/sectile.js"></script>', expect.stringContaining('<sectile-viewer ')],
    });
    const folder = first.folder as string;
    writeFileSync(join(folder, 'sectile.js'), 'old');
    writeFileSync(join(folder, 'own.css'), 'mine');
    // A file that an earlier version wrote and this one does not.
    const marker = JSON.parse(readFileSync(join(folder, 'sectile-embed.json'), 'utf8'));
    mkdirSync(join(folder, 'gone'));
    writeFileSync(join(folder, 'gone/old.js'), 'old');
    writeFileSync(join(work, 'outside.txt'), 'not ours');
    marker.files.push('gone/old.js', '../outside.txt');
    writeFileSync(join(folder, 'sectile-embed.json'), JSON.stringify(marker));

    const second = JSON.parse(embed(work, '--json'));
    expect(second).toMatchObject({ updated: true, files: first.files, viewer: first.viewer });
    expect(readFileSync(join(folder, 'sectile.js'), 'utf8')).not.toBe('old');
    expect(readFileSync(join(folder, 'own.css'), 'utf8')).toBe('mine');
    expect(existsSync(join(folder, 'gone'))).toBe(false);
    expect(readFileSync(join(work, 'outside.txt'), 'utf8')).toBe('not ours');
  });

  test('leaves a folder alone that it did not write, and says so', () => {
    mkdirSync(join(work, 'sectile'));
    writeFileSync(join(work, 'sectile/sectile.js'), 'theirs');
    expect(() => embed(work)).toThrow(/not written by "sectile embed".*left as it is/);
    expect(readdirSync(join(work, 'sectile'))).toEqual(['sectile.js']);
    expect(readFileSync(join(work, 'sectile/sectile.js'), 'utf8')).toBe('theirs');
  });

  test('asks for a folder that there is', () => {
    expect(() => embed(join(work, 'nowhere'))).toThrow(/no such folder/);
    expect(() => embed()).toThrow(/folder of your web site/);
  });
});
