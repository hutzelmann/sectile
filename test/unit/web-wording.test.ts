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

  /** What a source file can show: its text without comments. */
  const source = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ' ');

  it('calls the assistant by what it is asked for, and the dialog as its button (scenario: One name for the assistant)', () => {
    const page = shown();
    expect(page).toContain('Add sections with an AI assistant');
    expect(page).toContain('Add sections with an assistant');
    expect(source('web/ask.js')).toContain("`${ids ? 'Change' : 'Add'} sections with an assistant`");
    expect(source('src/viewer/missing.ts')).toContain("`${this.offer === 'change' ? 'Change' : 'Add'} sections with an assistant`");
    expect(source('src/edit/tagask.ts')).toContain('>Add tags with an assistant</h2>');
    for (const file of ['web/index.html', 'web/ask.js', 'src/viewer/ask.ts', 'src/viewer/missing.ts', 'src/viewer/structure.ts', 'src/edit/tagask.ts', 'src/edit/view.ts']) {
      expect(source(file).match(/Get sections|Ask an assistant|Add these (sections|titles|tags)|Replace the sections/g), file).toBeNull();
    }
  });

  it('has one word for an act and its result, and for a PDF of the list (scenario: Words of the interface)', () => {
    for (const file of ['web/ask.js', 'web/collection.js', 'web/list.js', 'src/edit/state.ts', 'src/edit/view.ts']) {
      expect(source(file).match(/Taken back|[Tt]ake back|already open/g), file).toBeNull();
    }
  });

  it('says you, and never I or we (scenario: Words of the interface)', () => {
    expect(shown().match(/\b(I|me|my|we|us|our)\b/g)).toBeNull();
  });
});
