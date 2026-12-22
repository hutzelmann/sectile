// Holds files and functions to the limits of limits.json.
//
// What is above a limit today has a cap of its own in limits.json, at its present size. A cap
// may only fall: the check fails when something grows past its cap, and also when it has shrunk
// well below it, so that the gain is kept.
//
//   node scripts/check-limits.mjs           check
//   node scripts/check-limits.mjs --lower   write smaller caps; never raises or adds one
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const limits = JSON.parse(readFileSync('limits.json', 'utf8'));
const lower = process.argv.includes('--lower');
const CODE = /\.(ts|js|mjs|css|html)$/;

/** Tracked and new files of the repository that are code. */
function codeFiles() {
  return execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { encoding: 'utf8' })
    .split('\0')
    .filter((path) => /^(src|web|bin|standalone|scripts|test)\/|^[^/]+$/.test(path) && CODE.test(path) && existsSync(path));
}

const isTest = (path) => path.startsWith('test/');

function fileSizes(paths) {
  const sizes = new Map();
  for (const path of paths) {
    const text = readFileSync(path, 'utf8');
    const lines = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
    sizes.set(path, { values: [lines], max: limits.files[isTest(path) ? 'test' : 'source'] });
  }
  return sizes;
}

/**
 * What oxlint finds above the limit of a function rule, as sizes by "file::function". Functions
 * without a name share one key in their file; their sizes are compared largest first.
 */
function functionSizes(paths, rule, options, max, pattern) {
  const folder = mkdtempSync(join(tmpdir(), 'sectile-limits-'));
  const config = join(folder, 'oxlintrc.json');
  writeFileSync(config, JSON.stringify({ categories: { correctness: 'off' }, rules: { [rule]: ['error', options] } }));
  const run = spawnSync('node_modules/.bin/oxlint', ['-c', config, '-f', 'json', ...paths], { encoding: 'utf8', maxBuffer: 1 << 26 });
  rmSync(folder, { recursive: true, force: true });
  let report;
  try {
    report = JSON.parse(run.stdout);
  } catch {
    throw new Error(`oxlint did not report: ${run.stderr || run.stdout}`);
  }
  const sizes = new Map();
  for (const { filename, message } of report.diagnostics) {
    const found = pattern.exec(message);
    if (!found) throw new Error(`${filename}: unexpected message from oxlint: ${message}`);
    const name = /`([^`]+)`/.exec(message)?.[1] ?? '(anonymous)';
    const key = `${filename}::${name}`;
    const entry = sizes.get(key) ?? { values: [], max };
    entry.values.push(Number(found[1]));
    entry.values.sort((a, b) => b - a);
    sizes.set(key, entry);
  }
  return sizes;
}

/** Compares sizes with the caps of one kind. Returns the failures and the caps as they may be written. */
function compare(kind, unit, sizes, caps, slack) {
  const failures = [];
  const next = {};
  for (const [key, { values, max }] of sizes) {
    const own = [caps[key] ?? []].flat();
    const over = values.filter((value) => value > max);
    over.forEach((value, i) => {
      const cap = own[i] ?? max;
      if (value > cap) failures.push(`${key}: ${value} ${unit}, allowed ${cap}`);
      else if (cap - value > slack) failures.push(`${key}: down to ${value} ${unit}, lower its cap of ${cap} (--lower)`);
    });
  }
  for (const [key, cap] of Object.entries(caps)) {
    const entry = sizes.get(key);
    const over = entry ? entry.values.filter((value) => value > entry.max) : [];
    const own = [cap].flat();
    if (over.length < own.length) failures.push(`${key}: ${kind} cap no longer needed, remove it (--lower)`);
    const kept = own.slice(0, over.length).map((value, i) => Math.min(value, over[i]));
    if (kept.length > 0) next[key] = Array.isArray(cap) ? kept : kept[0];
  }
  return { failures, next };
}

const paths = codeFiles();
const scripts = paths.filter((path) => /\.(ts|js|mjs)$/.test(path));
// A test's describe block is one long function by nature; the file limit covers tests.
const kinds = {
  files: ['lines', fileSizes(paths), limits.files.slack],
  functionLines: ['lines in the function', functionSizes(
    scripts.filter((path) => !isTest(path)), 'max-lines-per-function',
    { max: limits.functionLines.max, skipBlankLines: true, skipComments: true },
    limits.functionLines.max, /too many lines \((\d+)\)/), limits.functionLines.slack],
  complexity: ['complexity', functionSizes(
    scripts, 'complexity', { max: limits.complexity.max }, limits.complexity.max, /complexity of (\d+)/), limits.complexity.slack],
};

const failures = [];
const caps = {};
for (const [kind, [unit, sizes, slack]] of Object.entries(kinds)) {
  const result = compare(kind, unit, sizes, limits.caps[kind], slack);
  failures.push(...result.failures);
  caps[kind] = Object.fromEntries(Object.entries(result.next).sort(([a], [b]) => a.localeCompare(b)));
}

if (lower) {
  writeFileSync('limits.json', `${JSON.stringify({ ...limits, caps }, null, 2)}\n`);
  console.log('limits.json: caps lowered where possible; run the check again.');
} else if (failures.length > 0) {
  console.error(`Limits (limits.json) broken:\n  ${failures.join('\n  ')}`);
  process.exitCode = 1;
}
