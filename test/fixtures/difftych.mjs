#!/usr/bin/env node
// Stands in for difftych in the tests: `compare` prints the recorded result of the two files,
// found by their bytes in test/fixtures/difftych/. A test that makes another build of a
// fixture by appending a comment gets the result of the fixture, with its own checksums.
//
// SECTILE_DIFFTYCH_RECORD=<program>  runs the real difftych and records what it writes
// SECTILE_DIFFTYCH_DELAY=<ms>        waits before it answers, to be ended while it runs
// SECTILE_DIFFTYCH_LOG=<file>        notes each comparison: its process id and its arguments
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const records = fileURLToPath(new URL('./difftych/', import.meta.url));
/** Comments appended after the end of a PDF. */
const APPENDED = /(?<=%%EOF\n)(?:%[^\n]*\n%%EOF\n)+$/;

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const fail = (message) => {
  process.stderr.write(`${message}\n`);
  process.exit(1);
};

/** A file as it is, and the fixture it was made from. */
function read(path) {
  if (!existsSync(path)) fail(`no such file: ${path}`);
  const bytes = readFileSync(path);
  const fixture = Buffer.from(bytes.toString('latin1').replace(APPENDED, ''), 'latin1');
  return { path, sha: sha(bytes), fixture };
}

/** Runs the real program on the two fixtures and keeps what it writes. */
function record(program, files, rest, to) {
  const folder = mkdtempSync(join(tmpdir(), 'sectile-difftych-'));
  try {
    const paths = files.map((file, i) => {
      const path = join(folder, `${i}.pdf`);
      writeFileSync(path, file.fixture);
      return path;
    });
    const run = spawnSync(program, ['compare', ...paths, ...rest], { maxBuffer: 64 * 1024 * 1024 });
    if (run.status !== 0) fail(String(run.stderr ?? run.error));
    mkdirSync(records, { recursive: true });
    writeFileSync(to, run.stdout);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

async function compare([before, after, ...rest]) {
  const { SECTILE_DIFFTYCH_RECORD: program, SECTILE_DIFFTYCH_DELAY: delay, SECTILE_DIFFTYCH_LOG: log } = process.env;
  if (log) appendFileSync(log, `${process.pid} compare ${[before, after, ...rest].join(' ')}\n`);
  if (delay) await new Promise((done) => setTimeout(done, Number(delay)));
  const files = [read(before), read(after)];
  const names = files.map((file) => sha(file.fixture));
  const recorded = join(records, `${names.map((name) => name.slice(0, 16)).join('-')}.json`);
  if (program) record(program, files, rest, recorded);
  if (!existsSync(recorded)) fail(`no recorded result for ${before} and ${after}`);
  let text = readFileSync(recorded, 'utf8');
  for (const [i, side] of ['before', 'after'].entries()) {
    text = text.replace(`"${side}":{"sha256":"${names[i]}"`, `"${side}":{"sha256":"${files[i].sha}"`);
  }
  process.stdout.write(text);
}

const [command, ...args] = process.argv.slice(2);
if (command === '--version') process.stdout.write('difftych 0.1.1\n');
else if (command === 'compare') await compare(args);
else fail(`unknown command ${command}`);
