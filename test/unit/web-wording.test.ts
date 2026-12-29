import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { textsOf } from './texts.js';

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
    expect(page).toContain('Add sections with AI');
    // The button says what its prompt asks for, in one place for all three cases.
    expect(source('web/asking.js')).toContain("{ both: 'Add groups and sections with AI', sections: 'Add sections with AI', groups: 'Add groups with AI' }");
    expect(source('web/ask.js')).toContain('ASK_WORDS[what]');
    expect(page).toContain('Add sections with an assistant');
    expect(source('web/ask.js')).toContain("`${ids ? 'Change sections' : onlyGroups ? 'Add groups' : 'Add sections'} with an assistant`");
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

describe('one word, "page", for every kind of PDF (scenario: Words of the interface)', () => {
  const root = new URL('../../', import.meta.url);
  const read = (path: string) => readFileSync(new URL(path, root), 'utf8');
  const under = (dir: string, kind: RegExp) => (readdirSync(new URL(dir, root), { recursive: true }) as string[]).filter((file) => kind.test(file)).map((file) => `${dir}/${file}`);

  /** The prompts for the assistant were measured as they are, and speak of slides to it. */
  const PROMPTS = ['src/core/prompt.ts', 'src/core/tagprompt.ts'];
  const STAYS = [
    // What is sent to the assistant after an answer with repeated names.
    /^Many names in your answer repeat\./,
    // The kinds of PDF that "lecture" stands for, as a sections file names them.
    /presentation,handout,slides,notes/,
  ];
  /** "slide" as a word of a sentence: not within a name of the code (`.slide`, `--_map-slide`), and not a name alone (`'slide'`). */
  const SLIDE = /(?<![-.\w])slides?(?![-\w])/i;

  it('reads the texts of a source file, and not its code', () => {
    const code = "const slide = { kind: 'slide' }; // a slide\nconst a = html`<p class=\"slide ${x ? `a ${slide}` : 'b'}\">One slide</p>`; const re = /slide's/;";
    expect(textsOf(code).map((text) => text.trim()).filter(Boolean)).toEqual(['slide', '<p', 'a', 'b', '">One slide</p>']);
  });

  it('says "slide" nowhere in the viewer, its extensions, the pages and the command line', () => {
    const files = [...under('src', /\.ts$/), ...under('web', /\.js$/), ...under('standalone', /\.js$/), ...under('bin', /\.mjs$/)].filter((file) => !PROMPTS.includes(file));
    expect(files.length).toBeGreaterThan(100);
    const found = files.flatMap((file) => textsOf(read(file))
      .filter((text) => SLIDE.test(text) && !/^slides?$/.test(text) && !STAYS.some((stays) => stays.test(text)))
      .map((text) => `${file}: ${text.trim().slice(0, 80)}`));
    expect(found).toEqual([]);
    for (const page of ['web/index.html', 'standalone/index.html']) expect(read(page).replace(/<(script|style)\b[\s\S]*?<\/\1>/g, ' ').match(SLIDE), page).toBeNull();
  });

  it('says "slides" in the documents only for that kind of PDF, and "slide" only as a placeholder title', () => {
    for (const file of ['README.md', ...under('docs', /\.md$/)]) {
      // Code keeps its names; "Slide 7" is what an authoring tool writes where a title is missing.
      const prose = read(file).replace(/```[\s\S]*?```|`[^`\n]*`|"Slide \d+"/g, ' ');
      expect(prose.match(/\bslide\b/gi), file).toBeNull();
    }
  });
});
