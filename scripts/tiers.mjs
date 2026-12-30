// The browser tests in tiers (test/tiers.json says which spec files test which sources).
// Usage: node scripts/tiers.mjs change [--since <commit>] [--list] [arguments for Playwright]
//        node scripts/tiers.mjs merge | full [arguments for Playwright]
//        node scripts/tiers.mjs check
//   change: the spec files of the areas that the changed files belong to, in Chromium. Changed is
//           what differs from where the branch left main, committed or not. A file that no area
//           knows may break anything: then the tier is `merge`.
//   merge:  every spec file in Chromium, and in Firefox those where the browsers can differ.
//   full:   every spec file in every browser.
//   check:  every spec file belongs to an area, and every pattern of the table matches a file.
// The build is skipped while nothing it reads has changed. Tests tagged @alone run after the others, one at a time.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const smoke = 'test/smoke/';
const table = JSON.parse(readFileSync(join(root, 'test/tiers.json'), 'utf8'));
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);

/** A pattern as a test of a path: `*` stands for a part of a name, `**` for any path. */
const pattern = (text) => {
  const source = text.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\/?|\*/g, (stars) => (stars === '*' ? '[^/]*' : '.*'));
  const test = new RegExp(`^${source}$`);
  return (path) => test.test(path);
};
const among = (patterns, path) => patterns.some((text) => pattern(text)(path));

const smokeFiles = () => readdirSync(join(root, smoke), { recursive: true }).map((name) => String(name));
const specs = () => smokeFiles().filter((name) => name.endsWith('.spec.ts')).map((name) => name.slice(0, -'.spec.ts'.length)).sort();
const specsOf = (area, all) => all.filter((spec) => among(area.specs, spec));

/** The spec files that use a helper or a page of test/smoke: they name it, or a helper they import does. */
function usersOf(file, all) {
  const names = (name) => new RegExp(`['"\`/]${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
  const text = (path) => readFileSync(join(root, smoke, path), 'utf8');
  const helpers = smokeFiles().filter((path) => path.endsWith('.ts') && !path.endsWith('.spec.ts')).map((path) => path.slice(0, -3));
  // Grows while it is walked: a helper that names one of these carries it to the spec files that import that helper.
  const carriers = [file.split('/').pop().replace(/\.ts$/, '')];
  for (const carried of carriers) {
    for (const helper of helpers) if (!carriers.includes(helper) && names(carried).test(text(`${helper}.ts`))) carriers.push(helper);
  }
  return all.filter((spec) => carriers.some((carried) => names(carried).test(text(`${spec}.spec.ts`))));
}

/**
 * What a change of these files has to run: `specs`, or `all` with the files that no area knows.
 * `why` says for each spec file what chose it.
 */
export function select(files) {
  const all = specs();
  const why = new Map();
  const unknown = [];
  const pick = (spec, reason) => why.set(spec, [...(why.get(spec) ?? []), reason]);
  for (const file of files) {
    if (among(table.untested, file)) continue;
    if (file.startsWith(smoke)) {
      const spec = file.slice(smoke.length).replace(/\.spec\.ts$/, '');
      const chosen = file.endsWith('.spec.ts') ? all.filter((name) => name === spec) : usersOf(file, all);
      // A spec file that is gone runs nothing; a helper that nothing names is not known.
      if (chosen.length === 0 && (!file.endsWith('.spec.ts') || existsSync(join(root, file)))) unknown.push(file);
      for (const name of chosen) pick(name, file);
      continue;
    }
    const areas = Object.entries(table.areas).filter(([, area]) => among(area.sources, file));
    if (areas.length === 0) unknown.push(file);
    for (const [name, area] of areas) for (const spec of specsOf(area, all)) pick(spec, `${file} (${name})`);
  }
  if (why.size > 0) for (const spec of table.always) if (!why.has(spec)) pick(spec, 'always');
  return { all: unknown.length > 0, unknown, specs: all.filter((spec) => why.has(spec)), why };
}

/** What is wrong with the table, one line each. */
function faults() {
  const all = specs();
  const tracked = git('ls-files', '-co', '--exclude-standard');
  const found = [];
  const areas = Object.entries(table.areas);
  for (const spec of all) {
    if (!areas.some(([, area]) => among(area.specs, spec))) found.push(`${smoke}${spec}.spec.ts belongs to no area of test/tiers.json`);
  }
  for (const [name, area] of areas) {
    for (const text of area.specs) if (!all.some(pattern(text))) found.push(`area ${name}: no spec file is called ${text}`);
    for (const text of area.sources) if (!tracked.some(pattern(text))) found.push(`area ${name}: no file matches ${text}`);
  }
  for (const text of table.untested) if (!tracked.some(pattern(text))) found.push(`untested: no file matches ${text}`);
  for (const list of ['always', 'chromiumOnly']) {
    for (const spec of table[list]) if (!all.includes(spec)) found.push(`${list}: no spec file is called ${spec}`);
  }
  return found;
}

/** The files that differ from `since`, or from where the branch left main; with those git does not know yet. */
function changed(since) {
  const main = ['main', 'origin/main'].find((ref) => spawnSync('git', ['rev-parse', '--verify', '-q', ref], { cwd: root }).status === 0);
  const base = since ?? (main ? git('merge-base', 'HEAD', main)[0] : 'HEAD');
  return [...new Set([...git('diff', '--name-only', base), ...git('ls-files', '--others', '--exclude-standard')])].sort();
}

/** Builds, unless what the build reads is as it was at the last build. */
function build() {
  const inputs = git('ls-files', '-co', '--exclude-standard', '--', ...table.built).filter((file) => existsSync(join(root, file)));
  const hash = createHash('sha256');
  for (const file of inputs) hash.update(file).update('\0').update(readFileSync(join(root, file))).update('\0');
  const state = hash.digest('hex');
  const stamp = join(root, 'dist/.inputs');
  if (existsSync(stamp) && readFileSync(stamp, 'utf8') === state && existsSync(join(root, 'dist/site/index.html'))) {
    console.log('tiers: nothing the build reads has changed, dist/ is kept');
    return;
  }
  run('npm', ['run', 'build']);
  writeFileSync(stamp, state);
}

function run(command, args, env = {}) {
  const done = spawnSync(command, args, { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } });
  if (done.status !== 0) process.exit(done.status ?? 1);
}

function main([tier, ...rest]) {
  if (tier === 'check') {
    const found = faults();
    for (const line of found) console.error(line);
    process.exit(found.length > 0 ? 1 : 0);
  }
  if (!['change', 'merge', 'full'].includes(tier)) {
    console.error('usage: node scripts/tiers.mjs change|merge|full|check [--since <commit>] [--list] [arguments for Playwright]');
    process.exit(2);
  }
  const at = rest.indexOf('--since');
  const since = at < 0 ? undefined : rest.splice(at, 2)[1];
  const list = rest.includes('--list') && rest.splice(rest.indexOf('--list'), 1).length > 0;
  let files = [];
  let projects = [];
  if (tier === 'change') {
    const chosen = select(changed(since));
    if (chosen.all) {
      console.log(`tiers: no area knows ${chosen.unknown.join(', ')}: the tier is merge`);
      tier = 'merge';
    } else {
      console.log(chosen.specs.length > 0 ? `tiers: ${chosen.specs.length} spec files in Chromium` : 'tiers: the change needs no browser test');
      for (const spec of chosen.specs) console.log(`  ${spec}: ${chosen.why.get(spec).join(', ')}`);
      if (chosen.specs.length === 0) return;
      files = chosen.specs.map((spec) => `${smoke}${spec}.spec.ts`);
      projects = ['--project=chromium'];
    }
  }
  if (list) return;
  run('npm', ['run', 'fixtures']);
  build();
  run('npx', ['playwright', 'test', ...files, ...projects, '--grep-invert', '@alone', ...rest], { SECTILE_TIER: tier });
  // Tests that compare times fail beside others on a busy machine: they run afterwards, one at a time.
  // In a folder of its own: a run empties its folder first, and the traces of the run before are to stay.
  run('npx', ['playwright', 'test', ...files, ...projects, '--grep', '@alone', '--pass-with-no-tests', ...rest, '--workers=1', '--output=test-results/alone'], { SECTILE_TIER: tier });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
