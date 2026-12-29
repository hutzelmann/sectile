import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/*
 * The recorded results the other tests rely on are those the real program writes. It is looked
 * for as `sectile watch` does; without it this is skipped, unless SECTILE_DIFFTYCH_REQUIRED=1.
 */

const records = fileURLToPath(new URL('../fixtures/difftych/', import.meta.url));
const out = fileURLToPath(new URL('../fixtures/out/', import.meta.url));
const program = process.env.SECTILE_DIFFTYCH || 'difftych';
const required = process.env.SECTILE_DIFFTYCH_REQUIRED === '1';

const installed = (() => {
  try {
    execFileSync(program, ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

/** The fixtures by the start of their checksum. */
const fixtures = new Map(readdirSync(out).filter((name) => name.endsWith('.pdf'))
  .map((name) => [createHash('sha256').update(readFileSync(out + name)).digest('hex').slice(0, 16), out + name]));

describe.skipIf(!installed && !required)('the recorded results', () => {
  it.each(readdirSync(records))('%s is what difftych writes for the pair', (name) => {
    const files = name.replace('.json', '').split('-').map((hash) => fixtures.get(hash));
    expect(files, 'both files are fixtures; record again after a change of them (npm run record)').not.toContain(undefined);
    const written = execFileSync(program, ['compare', ...(files as string[])], { maxBuffer: 64 * 1024 * 1024 });
    expect(written.toString()).toBe(readFileSync(records + name, 'utf8'));
  });
});

describe.skipIf(installed || required)('without difftych', () => {
  it('the recorded results are not checked against the real program', () => {});
});
