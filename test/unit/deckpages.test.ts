import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const viewer = join(import.meta.dirname, '../../src/viewer');

describe('pages in the element', () => {
  // `Frame.pages` are pages within one PDF. Handed on as a deck page one is right with one PDF
  // and silently wrong with several: `src/viewer/pages.ts` and `pageAt` turn them into deck pages.
  it('are never taken from a slide by hand', () => {
    const files = readdirSync(viewer, { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.ts'));
    expect(files.length).toBeGreaterThan(20);
    expect(files.filter((name) => readFileSync(join(viewer, name), 'utf8').includes('.pages['))).toEqual([]);
  });
});
