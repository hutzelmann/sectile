// The one place where sectile meets the program difftych: it is found, asked for its version
// and run on two PDFs, one comparison at a time. No shell, no network.
import { execFile, spawn } from 'node:child_process';
import { statSync } from 'node:fs';
import { delimiter, isAbsolute, join, resolve } from 'node:path';

/** The oldest version sectile works with. The format version of a result is the promise for later ones. */
const LEAST_VERSION = [0, 2, 0];
const FORMAT = 'difftych-result';
const FORMAT_VERSION = 1;
const MEGABYTE = 1024 * 1024;
/** Results held in memory, the oldest going first. */
const KEPT = 32;

const older = (version, least) => {
  const at = version.findIndex((part, i) => part !== least[i]);
  return at >= 0 && version[at] < least[at];
};

/** What the program says of its version: its standard output, or null when it cannot be run. */
const versionOf = (program) => new Promise((done) => {
  execFile(program, ['--version'], { timeout: 5000, windowsHide: true }, (error, stdout) => done(error ? { error } : { stdout }));
});

function isFile(path) {
  try {
    return statSync(path).isFile();
  } catch {
    // Not there.
    return false;
  }
}

/** A path the caller named: it must be a file. */
function named(path) {
  const program = resolve(path);
  if (!isFile(program)) throw new Error(`${program} is not a file`);
  return program;
}

/**
 * `difftych.exe` in a folder of PATH, or null. On Windows a bare name is looked for in the
 * current folder first, which may be a folder of builds from anywhere; PATH alone is asked.
 */
function onWindowsPath(path = '') {
  const folders = path.split(delimiter).map((folder) => folder.replaceAll('"', '')).filter((folder) => isAbsolute(folder));
  return folders.map((folder) => join(folder, 'difftych.exe')).find(isFile) ?? null;
}

/**
 * The difftych to compare with: `option` (a path), else the path in SECTILE_DIFFTYCH, else
 * `difftych` in PATH. `program` is null when builds cannot be compared, `reason` then says why
 * in a few words. `line` is what the terminal is told once.
 */
export async function findDifftych(option, env = process.env, platform = process.platform) {
  const path = option || env.SECTILE_DIFFTYCH;
  let program = 'difftych';
  if (path) program = named(path);
  else if (platform === 'win32') program = onWindowsPath(process.env.PATH);
  const { stdout, error } = program ? await versionOf(program) : { error: { code: 'ENOENT' } };
  const without = (reason, line = reason) => ({ program: null, reason, line: `${line}: changed pages are not flagged.` });
  if (!path && error?.code === 'ENOENT') {
    const reason = 'difftych is not installed';
    return { program: null, reason, line: `${reason}: changed pages are not flagged. See docs/watch.md, "Changed pages need difftych".` };
  }
  const found = /^difftych (\d+)\.(\d+)\.(\d+)\s*$/.exec(stdout ?? '');
  if (!found) return without('difftych does not answer', `${program} does not answer as difftych does`);
  const version = found.slice(1).map(Number);
  if (older(version, LEAST_VERSION)) {
    const reason = `difftych ${version.join('.')} is older than ${LEAST_VERSION.join('.')}`;
    return without(reason, `${reason}, which sectile needs`);
  }
  return { program, reason: null, line: `comparing builds with difftych ${version.join('.')}` };
}

/** Why the bytes are no result sectile reads, or null. */
function fault(bytes) {
  let result;
  try {
    result = JSON.parse(bytes.toString('utf8'));
  } catch {
    return { reason: 'difftych wrote no result' };
  }
  if (result?.format !== FORMAT) return { reason: 'difftych wrote no result' };
  if (result.version === FORMAT_VERSION) return null;
  return { reason: `this difftych writes result format ${result.version}; this sectile reads format ${FORMAT_VERSION}`, format: true };
}

/**
 * Runs the program on two files and gives what it wrote: `{ bytes }`, or `{ reason }`. `ended`
 * stops it, after which nothing is given.
 */
function runProgram({ program, limit, grace, maxOutput }, before, after) {
  const child = spawn(program, ['compare', before, after, '--time-limit', String(limit)],
    { shell: false, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let reason = null;
  const kill = (why) => {
    reason ??= why;
    child.kill();
  };
  // The limit of difftych is processor time; this one is the clock's.
  const clock = setTimeout(() => kill(`it took more than ${limit + grace} s`), (limit + grace) * 1000);
  const out = [];
  let size = 0;
  child.stdout.on('data', (chunk) => {
    size += chunk.length;
    if (size > maxOutput) kill(`difftych wrote more than ${Math.round(maxOutput / MEGABYTE)} MB`);
    else out.push(chunk);
  });
  let said = '';
  child.stderr.on('data', (chunk) => { if (said.length < 4096) said = (said + chunk).slice(0, 4096); });
  const done = new Promise((finish) => {
    child.on('error', (error) => finish({ reason: `difftych could not be run: ${error.code ?? error.message}` }));
    child.on('close', (code) => {
      clearTimeout(clock);
      if (reason) finish({ reason });
      else if (code === 0) finish({ bytes: Buffer.concat(out) });
      else finish({ reason: said.split('\n')[0].trim() || 'difftych ended unexpectedly' });
    });
  });
  return { done, ended: () => kill('ended') };
}

/** Tells `log` once per PDF why it could not be compared, until it can be again. */
function teller(log) {
  const told = new Set();
  return {
    tell(name, { reason, format }) {
      const what = format ? 'format' : name;
      if (!told.has(what)) log(format ? reason : `could not compare ${name}: ${reason}`);
      told.add(what);
    },
    worked: (name) => told.delete(name),
  };
}

/**
 * Compares builds with `program`, one pair at a time, others waiting in order. `log` is told
 * once per PDF why it could not be compared.
 */
export function difftychRunner({ program, limit = 60, grace = 10, maxOutput = 64 * MEGABYTE, log = () => {} }) {
  const results = new Map();
  /** By key: `{ before, after, waiting: Set<{ name, answer }>, run }`, in the order they came. */
  const jobs = new Map();
  const { tell, worked } = teller(log);
  let running = null;

  /** Tells those who wait for a job, and forgets it. */
  function finish(key, answer) {
    const job = jobs.get(key);
    jobs.delete(key);
    for (const waiter of job.waiting) waiter.answer(answer);
  }

  function settle(key, { bytes, reason }) {
    const job = jobs.get(key);
    const failed = bytes ? fault(bytes) : { reason };
    const [first] = job.waiting;
    if (failed) {
      tell(first.name, failed);
      return finish(key, { status: 502, reason: failed.reason });
    }
    worked(first.name);
    results.set(key, bytes);
    if (results.size > KEPT) results.delete(results.keys().next().value);
    return finish(key, { status: 200, bytes });
  }

  function next() {
    if (running || jobs.size === 0) return;
    const [[key, job]] = jobs;
    running = { key, run: runProgram({ program, limit, grace, maxOutput }, job.before, job.after) };
    const own = running;
    void own.run.done.then((outcome) => {
      if (running !== own) return;
      running = null;
      settle(key, outcome);
      next();
    });
  }

  /** Forgets a job nobody waits for, and ends its run. */
  function drop(key) {
    jobs.delete(key);
    if (running?.key !== key) return;
    running.run.ended();
    running = null;
    next();
  }

  return {
    /**
     * The result for the PDF `name`, from the files `before` and `after` whose bytes `key`
     * names: `answer` gets `{ status: 200, bytes }` or `{ status, reason }`. The function
     * returned says that nobody waits for it any more.
     */
    compare({ name, key, before, after }, answer) {
      const known = results.get(key);
      if (known) {
        answer({ status: 200, bytes: known });
        return () => {};
      }
      let job = jobs.get(key);
      if (!job) jobs.set(key, job = { before, after, waiting: new Set() });
      const waiter = { name, answer };
      job.waiting.add(waiter);
      next();
      return () => {
        if (job.waiting.delete(waiter) && job.waiting.size === 0 && jobs.get(key) === job) drop(key);
      };
    },
    /** A newer build of the PDF `name`: what still compares an older one ends. */
    superseded(name) {
      const left = [];
      for (const [key, job] of jobs) {
        for (const waiter of job.waiting) {
          if (waiter.name !== name) continue;
          job.waiting.delete(waiter);
          waiter.answer({ status: 409, reason: 'superseded' });
        }
        if (job.waiting.size === 0) left.push(key);
      }
      // The running one last, so that no job is started only to be ended.
      for (const key of left.sort((a) => (a === running?.key ? 1 : -1))) drop(key);
    },
    stop() {
      jobs.clear();
      running?.run.ended();
      running = null;
    },
  };
}

/** What a server needs of it: the runner, or null with the reason; the terminal is told once. */
export async function openDifftych({ difftych, compareLimit }, log) {
  const { program, reason, line } = await findDifftych(difftych);
  log(line);
  return { reason, runner: program ? difftychRunner({ program, limit: compareLimit, log }) : null };
}
