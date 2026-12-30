import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { difftychRunner, findDifftych, type Answer } from '../../bin/difftych.mjs';

/* How `sectile watch` finds difftych and runs it, with programs that stand in for it. */

const standIn = fileURLToPath(new URL('../fixtures/difftych.mjs', import.meta.url));
const out = fileURLToPath(new URL('../fixtures/out/', import.meta.url));
const work = mkdtempSync(join(tmpdir(), 'sectile-difftych-test-'));
let made = 0;
afterAll(() => rmSync(work, { recursive: true, force: true }));

/** A program that runs `body`, JavaScript, with the arguments in `args`. */
function program(body: string): string {
  const path = join(work, `p${made++}.mjs`);
  writeFileSync(path, `#!${process.execPath}\nconst args = process.argv.slice(2);\n${body}\n`);
  chmodSync(path, 0o755);
  return path;
}

const versioned = (version: string) => program(`process.stdout.write('difftych ${version}\\n');`);
const RESULT = '{"format":"difftych-result","version":1}\n';
/** A program that notes each run and its process id in `log`, waits, and writes a result. */
const slow = (log: string, ms: number) => program(`
  import { appendFileSync } from 'node:fs';
  appendFileSync(${JSON.stringify(log)}, process.pid + ' ' + args[1] + '\\n');
  setTimeout(() => process.stdout.write(${JSON.stringify(RESULT)}), ${ms});`);

const runners: ReturnType<typeof difftychRunner>[] = [];
afterEach(() => runners.splice(0).forEach((runner) => runner.stop()));
function runner(options: Parameters<typeof difftychRunner>[0]) {
  const made_ = difftychRunner(options);
  runners.push(made_);
  return made_;
}

const job = (key: string, name = 'deck.pdf', before = 'a.pdf', after = 'b.pdf') => ({ name, key, before, after });
/** The answer to a job, and the function that says nobody waits for it. */
function ask(on: ReturnType<typeof difftychRunner>, asked: ReturnType<typeof job>) {
  let leave = () => {};
  const answer = new Promise<Answer>((done) => { leave = on.compare(asked, done); });
  return { answer, leave: () => leave() };
}

const linesOf = (log: string) => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : []);
const alive = (line: string) => {
  try {
    process.kill(Number(line.split(' ')[0]), 0);
    return true;
  } catch {
    return false;
  }
};

describe('finding difftych', () => {
  it('takes the option, then SECTILE_DIFFTYCH, then PATH', async () => {
    const [option, variable] = [versioned('0.2.0'), versioned('0.3.0')];
    const found = await findDifftych(option, { SECTILE_DIFFTYCH: variable });
    expect(found).toEqual({ program: option, reason: null, line: 'comparing builds with difftych 0.2.0' });
    expect((await findDifftych(null, { SECTILE_DIFFTYCH: variable })).line).toBe('comparing builds with difftych 0.3.0');
    const missing = await findDifftych(null, {});
    // What PATH holds depends on the machine that runs the tests.
    expect(missing.program === 'difftych' || missing.reason === 'difftych is not installed').toBe(true);
  });

  it('says that it is not installed where PATH has none', async () => {
    const path = process.env.PATH;
    process.env.PATH = [work, ''].join(delimiter);
    try {
      expect(await findDifftych(null, {})).toEqual({
        program: null, reason: 'difftych is not installed',
        line: 'difftych is not installed: changed pages are not flagged. See docs/watch.md, "Changed pages need difftych".',
      });
    } finally {
      process.env.PATH = path;
    }
  });

  it('on Windows takes difftych.exe from the folders of PATH, never from the current one', async () => {
    const folder = join(work, 'windows');
    mkdirSync(folder);
    const installed = join(folder, 'difftych.exe');
    renameSync(versioned('0.3.0'), installed);
    const [path, cwd] = [process.env.PATH, process.cwd()];
    try {
      process.env.PATH = [join(work, 'none'), `"${folder}"`].join(delimiter);
      expect((await findDifftych(null, {}, 'win32')).program).toBe(installed);
      process.chdir(folder);
      process.env.PATH = ['', '.'].join(delimiter);
      expect((await findDifftych(null, {}, 'win32')).reason).toBe('difftych is not installed');
    } finally {
      process.env.PATH = path;
      process.chdir(cwd);
    }
  });

  it('refuses a path that is no file', async () => {
    await expect(findDifftych(join(work, 'none'), {})).rejects.toThrow(`${join(work, 'none')} is not a file`);
    await expect(findDifftych(null, { SECTILE_DIFFTYCH: work })).rejects.toThrow(`${work} is not a file`);
  });

  it('does not take an older version', async () => {
    for (const version of ['0.1.1', '0.1.0', '0.0.9']) {
      expect(await findDifftych(versioned(version), {})).toEqual({
        program: null, reason: `difftych ${version} is older than 0.2.0`,
        line: `difftych ${version} is older than 0.2.0, which sectile needs: changed pages are not flagged.`,
      });
    }
    expect((await findDifftych(versioned('1.0.0'), {})).reason).toBeNull();
  });

  it('does not take a program that does not answer as difftych', async () => {
    for (const other of [program('process.stdout.write("something 1.0\\n");'), program('process.exit(3);')]) {
      expect((await findDifftych(other, {})).reason).toBe('difftych does not answer');
    }
  });
});

describe('running difftych', () => {
  const pdf = (name: string) => `${out}${name}`;
  const deck = () => job('k', 'deck.pdf', pdf('deck.pdf'), pdf('deck-v2.pdf'));

  it('gives the bytes the program wrote, and keeps them', async () => {
    const log = join(work, 'kept.log');
    const counted = program(`
      import { appendFileSync } from 'node:fs';
      import { spawnSync } from 'node:child_process';
      appendFileSync(${JSON.stringify(log)}, args.join(' ') + '\\n');
      process.stdout.write(spawnSync(process.execPath, [${JSON.stringify(standIn)}, ...args]).stdout);`);
    const on = runner({ program: counted, limit: 7 });
    const first = await ask(on, deck()).answer;
    expect(first.status).toBe(200);
    expect(JSON.parse(String(first.bytes)).format).toBe('difftych-result');
    expect((await ask(on, deck()).answer).bytes).toEqual(first.bytes);
    expect(linesOf(log)).toEqual([`compare ${pdf('deck.pdf')} ${pdf('deck-v2.pdf')} --time-limit 7`]);
  });

  it('runs one comparison for all who ask for the same, and one at a time', async () => {
    const log = join(work, 'turns.log');
    const on = runner({ program: slow(log, 1500) });
    const answers = [ask(on, job('one', 'deck.pdf', 'first')), ask(on, job('one', 'deck.pdf', 'first')), ask(on, job('two', 'x.pdf', 'second'))];
    await expect.poll(() => linesOf(log).length).toBe(1);
    expect((await Promise.all(answers.map((each) => each.answer))).map((each) => each.status)).toEqual([200, 200, 200]);
    expect(linesOf(log).map((line) => line.split(' ')[1])).toEqual(['first', 'second']);
  });

  it('ends a run nobody waits for, and drops one that waits for its turn', async () => {
    const log = join(work, 'leave.log');
    const on = runner({ program: slow(log, 60000) });
    const running = ask(on, job('one', 'deck.pdf', 'first'));
    const waiting = ask(on, job('two', 'deck.pdf', 'second'));
    await expect.poll(() => linesOf(log).length).toBe(1);
    waiting.leave();
    running.leave();
    await expect.poll(() => linesOf(log).some(alive)).toBe(false);
    expect(linesOf(log)).toHaveLength(1);
  });

  it('ends what compares an older build, also what waits, and leaves other PDFs', async () => {
    const log = join(work, 'newer.log');
    const on = runner({ program: slow(log, 500) });
    const old = [ask(on, job('one', 'deck.pdf', 'first')), ask(on, job('two', 'deck.pdf', 'second'))];
    const other = ask(on, job('three', 'small.pdf', 'third'));
    await expect.poll(() => linesOf(log).length).toBe(1);
    on.superseded('deck.pdf');
    expect((await Promise.all(old.map((each) => each.answer))).map((each) => each.status)).toEqual([409, 409]);
    expect((await other.answer).status).toBe(200);
    expect(linesOf(log).map((line) => line.split(' ')[1])).toEqual(['first', 'third']);
    expect(linesOf(log).some(alive)).toBe(false);
  });

  it('ends all when it stops', async () => {
    const log = join(work, 'stop.log');
    const on = runner({ program: slow(log, 60000) });
    ask(on, job('one'));
    await expect.poll(() => linesOf(log).length).toBe(1);
    on.stop();
    await expect.poll(() => linesOf(log).some(alive)).toBe(false);
  });

  it('fails with the first line of standard error, told once per PDF, and keeps no failure', async () => {
    const lines: string[] = [];
    for (const code of [1, 2]) {
      const on = runner({
        program: program(`process.stderr.write('the file is cut off\\nmore\\n'); process.exit(${code});`), log: (line) => lines.push(line),
      });
      for (const key of ['one', 'one', 'two']) expect(await ask(on, job(key)).answer).toEqual({ status: 502, reason: 'the file is cut off' });
    }
    expect(lines).toEqual(['could not compare deck.pdf: the file is cut off', 'could not compare deck.pdf: the file is cut off']);
  });

  it('fails when the program is ended from outside or is gone', async () => {
    const killed = runner({ program: program('process.kill(process.pid, "SIGKILL");') });
    expect(await ask(killed, job('k')).answer).toEqual({ status: 502, reason: 'difftych ended unexpectedly' });
    const gone = runner({ program: join(work, 'gone') });
    expect(await ask(gone, job('k')).answer).toMatchObject({ status: 502, reason: 'difftych could not be run: ENOENT' });
  });

  it('ends a run at the limit of the clock', async () => {
    const log = join(work, 'clock.log');
    const on = runner({ program: slow(log, 60000), limit: 1, grace: 0 });
    expect(await ask(on, job('k')).answer).toEqual({ status: 502, reason: 'it took more than 1 s' });
    expect(linesOf(log).some(alive)).toBe(false);
  });

  it('ends a run that writes too much', async () => {
    const on = runner({ program: program('setInterval(() => process.stdout.write("x".repeat(1 << 16)), 1);'), maxOutput: 1 << 20 });
    expect(await ask(on, job('k')).answer).toEqual({ status: 502, reason: 'difftych wrote more than 1 MB' });
  });

  it('takes no result of another format version, and says it once', async () => {
    const lines: string[] = [];
    const on = runner({
      program: program('process.stdout.write(JSON.stringify({ format: "difftych-result", version: 2 }));'), log: (line) => lines.push(line),
    });
    const reason = 'this difftych writes result format 2; this sectile reads format 1';
    expect(await ask(on, job('one')).answer).toEqual({ status: 502, reason });
    expect(await ask(on, job('two', 'small.pdf')).answer).toEqual({ status: 502, reason });
    expect(lines).toEqual([reason]);
    const other = runner({ program: program('process.stdout.write("no JSON");') });
    expect(await ask(other, job('k')).answer).toEqual({ status: 502, reason: 'difftych wrote no result' });
  });
});
