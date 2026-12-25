import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('wording of the web page', () => {
  it('names no authoring tool (scenario: Any PDF, whatever wrote it)', () => {
    for (const file of ['index.html', 'page.js', 'collection.js']) {
      const text = readFileSync(new URL(`../../web/${file}`, import.meta.url), 'utf8');
      expect(text.match(/beamer|latex|powerpoint|marp|keynote/gi), file).toBeNull();
    }
  });

  /** What the page shows: its text without tags, scripts and styles. */
  const shown = () => readFileSync(new URL('../../web/index.html', import.meta.url), 'utf8')
    .replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/g, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ');

  it('speaks of pages, PDFs and groups, to nobody in particular (scenario: Words of the interface)', () => {
    expect(shown().match(/\b(lectures?|lecturers?|students?|decks?|slides?|course)\b/gi)).toBeNull();
  });

  it('says you, and never I or we (scenario: Words of the interface)', () => {
    expect(shown().match(/\b(I|me|my|we|us|our)\b/g)).toBeNull();
  });
});
