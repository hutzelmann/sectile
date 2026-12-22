import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('wording of the web page', () => {
  it('names no authoring tool (scenario: Any PDF, whatever wrote it)', () => {
    for (const file of ['index.html', 'page.js', 'collection.js']) {
      const text = readFileSync(new URL(`../../web/${file}`, import.meta.url), 'utf8');
      expect(text.match(/beamer|latex|powerpoint|marp|keynote/gi), file).toBeNull();
    }
  });
});
