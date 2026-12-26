import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as core from '../../src/core/index.js';
import * as edit from '../../src/edit/index.js';
import * as marks from '../../src/marks/index.js';
import * as reader from '../../src/reader.js';
import * as watch from '../../src/watch/index.js';

// The public interface changes only on purpose: update the snapshot with `npx vitest run -u exports`.

/** The names of the export statements of src/index.ts, which needs a DOM to be imported. */
function indexNames(): string[] {
  const source = readFileSync(new URL('../../src/index.ts', import.meta.url), 'utf8');
  return [...source.matchAll(/^export\s+(?:\*|\{([^}]*)\})\s+from\s+'([^']+)'/gm)].flatMap(([, list, from]) => (list === undefined
    ? [`* from ${from}`]
    : list.split(',').map((name) => name.trim()).filter(Boolean))).sort();
}

describe('exports', () => {
  it('of sectile/core', () => expect(Object.keys(core).sort()).toMatchSnapshot());
  it('of sectile/edit', () => expect(Object.keys(edit).sort()).toMatchSnapshot());
  it('of sectile/marks', () => expect(Object.keys(marks).sort()).toMatchSnapshot());
  it('of sectile/watch', () => expect(Object.keys(watch).sort()).toMatchSnapshot());
  it('of sectile/reader', () => expect(Object.keys(reader).sort()).toMatchSnapshot());
  it('of sectile', () => expect(indexNames()).toMatchSnapshot());
});
