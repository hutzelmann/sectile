import { spawn, type ChildProcess } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const repo = fileURLToPath(new URL('../..', import.meta.url));

test.describe('sectile watch with a look at the folder that fails', () => {
  let server: ChildProcess;
  let work: string;

  test.afterEach(() => {
    server.kill('SIGINT');
    rmSync(work, { recursive: true, force: true });
  });

  test('keeps serving, says so once, and takes the PDF up when it can', async ({}, testInfo) => {
    const port = 4240 + testInfo.parallelIndex;
    work = mkdtempSync(join(tmpdir(), 'sectile-scan-test-'));
    const folder = join(work, 'build');
    mkdirSync(folder);
    const pdf = (name: string) => copyFileSync(join(repo, 'test/fixtures/out/small.pdf'), join(folder, name));
    pdf('a.pdf');
    let output = '';
    server = spawn('node', [join(repo, 'bin/sectile.mjs'), 'watch', folder, '--port', String(port)]);
    server.stdout!.on('data', (chunk) => { output += String(chunk); });
    server.stderr!.on('data', (chunk) => { output += String(chunk); });
    await expect.poll(() => output).toContain('until the server stops');
    const store = /earlier states in (\S+) until/.exec(output)![1];
    const files = async () => {
      const answer = await (await fetch(`http://127.0.0.1:${port}/__sectile/files`)).json() as { files: { name: string }[] };
      return answer.files.map((file) => file.name);
    };
    const reports = () => output.split('could not take up b.pdf').length - 1;

    // Nothing can be made in the store: the look at a new PDF fails.
    chmodSync(store, 0o500);
    pdf('b.pdf');
    await expect.poll(reports).toBe(1);
    // Several more looks go by.
    await new Promise((done) => setTimeout(done, 1000));
    expect(reports()).toBe(1);
    expect(server.exitCode).toBeNull();
    expect(await files()).toEqual(['a.pdf']);

    chmodSync(store, 0o700);
    await expect.poll(files).toEqual(['a.pdf', 'b.pdf']);
  });
});
