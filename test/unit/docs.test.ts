import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/* Holds the documents to the code: links, attributes, events, methods, properties, colours, options. */

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (path: string): string => readFileSync(join(root, path), 'utf8');
const sourcesUnder = (folder: string): string =>
  readdirSync(join(root, folder), { recursive: true, encoding: 'utf8' })
    .filter((name) => /\.(ts|js|mjs)$/.test(name))
    .map((name) => read(join(folder, name)))
    .join('\n');

const documents = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '*.md'], { cwd: root, encoding: 'utf8' })
  .split('\n')
  .filter((path) => path !== '' && !path.startsWith('openspec/') && existsSync(join(root, path)));

/** The anchor GitHub gives a heading. */
const anchorOf = (heading: string): string =>
  heading.toLowerCase().replace(/[^\p{L}\p{N}\- _]/gu, '').trim().replaceAll(' ', '-');
const anchorsOf = (text: string): Set<string> =>
  new Set([...text.matchAll(/^#+ (.+)$/gm)].map(([, heading]) => anchorOf(heading)));

/** The names in backticks that begin the rows of the table under a heading. */
function rowsUnder(text: string, heading: string): string[] {
  const start = text.indexOf(`\n## ${heading}\n`);
  expect(start, `heading "${heading}"`).toBeGreaterThan(-1);
  const end = text.indexOf('\n## ', start + 1);
  const section = text.slice(start, end === -1 ? undefined : end);
  return [...section.matchAll(/^\| ((?:[^|\\]|\\.)+) \|/gm)]
    .flatMap(([, cell]) => [...cell.matchAll(/`([^`]+)`/g)].map(([, name]) => name));
}

const embedding = read('docs/embedding.md');
const viewer = read('src/viewer/viewer.ts');
const source = sourcesUnder('src');

describe('the documents', () => {
  it('link only to files and headings that exist', () => {
    const broken: string[] = [];
    for (const path of documents) {
      for (const found of read(path).matchAll(/\]\(([^)\s]+)\)|<(?:img|source)\b[^>]*?\bsrc(?:set)?="([^"]+)"/g)) {
        const link = found[1] ?? found[2];
        if (/^(https?:|mailto:)/.test(link)) continue;
        const [file, anchor] = link.split('#');
        const target = file === '' ? path : normalize(join(dirname(path), file));
        if (!existsSync(join(root, target))) broken.push(`${path}: ${link}`);
        else if (anchor && target.endsWith('.md') && !anchorsOf(read(target)).has(anchor)) broken.push(`${path}: ${link}`);
      }
    }
    expect(broken).toEqual([]);
  });

  it('list the attributes the element has', () => {
    const block = /static properties = \{([\s\S]*?)\n  \};/.exec(viewer)![1];
    const attributes = [...block.matchAll(/^\s+(\w+): \{([^}]*)\}/gm)]
      .filter(([, name, options]) => !name.startsWith('_') && !options.includes('attribute: false'))
      .map(([, name, options]) => /attribute: '([^']+)'/.exec(options)?.[1] ?? name);
    expect(rowsUnder(embedding, 'Attributes').sort()).toEqual([...attributes].sort());
  });

  it('list the properties and methods the element has, and no others', () => {
    const api = viewer.slice(viewer.indexOf('public API'), viewer.indexOf('protected firstUpdated'));
    const getters = [...api.matchAll(/^  get (\w+)\(/gm)].map(([, name]) => name);
    const methods = [...api.matchAll(/^  (\w+)(?:<[^>]*>)?\([^)]*\)[^;]*\{/gm)].map(([, name]) => name);
    // For tests only.
    const hidden = ['structureFacts'];
    const properties = rowsUnder(embedding, 'Properties').filter((name) => /^[a-zA-Z]+$/.test(name));
    expect(properties.filter((name) => !['sources', 'outline', 'pageTags'].includes(name)).sort())
      .toEqual(getters.filter((name) => !hidden.includes(name)).sort());
    const named = rowsUnder(embedding, 'Methods').map((name) => /^(\w+)\(/.exec(name)?.[1]).filter(Boolean);
    expect(named.sort()).toEqual(methods.sort());
  });

  it('list the events the element fires', () => {
    // The element's own events; those of its inner parts do not leave it.
    const inner = ['close', 'copied', 'navigate', 'seek', 'presenting', 'show'];
    const fired = [...source.matchAll(/new CustomEvent(?:<[^>]*>)?\('(\w+)'/g)].map(([, name]) => name)
      .filter((name) => !inner.includes(name));
    expect(rowsUnder(embedding, 'Events').sort()).toEqual([...new Set(fired)].sort());
    for (const [file, events] of [['docs/marks.md', ['mark', 'markkinds']], ['docs/watch.md', ['changes']]] as const) {
      for (const name of events) {
        expect(source).toContain(`emit('${name}'`);
        expect(read(file)).toContain(`| \`${name}\` |`);
      }
    }
  });

  it('name the colour properties the viewer reads, and no others', () => {
    const read_ = new Set([...source.matchAll(/var\((--sectile-[a-z0-9-]+[a-z0-9])[,)]/g)].map(([, name]) => name));
    const text = documents.map(read).join('\n')
      .replaceAll(/`(--sectile-(tone|change))-(\w+)`((?:, `-\w+`)+)/g, (_, stem: string, __, first: string, rest: string) =>
        [first, ...[...rest.matchAll(/`-(\w+)`/g)].map(([, name]) => name)].map((name) => `\`${stem}-${name}\``).join(' '))
      .replace('`--sectile-chapter-0` to `--sectile-chapter-5`', [0, 1, 2, 3, 4, 5].map((i) => `\`--sectile-chapter-${i}\``).join(' '));
    const named = new Set([...text.matchAll(/`(--sectile-[a-z0-9-]+[a-z0-9])`/g)].map(([, name]) => name));
    // One per tag, by its key.
    named.delete('--sectile-tag-exam');
    expect([...named].sort()).toEqual([...read_].sort());
  });

  it('list the options of the command line', () => {
    const optionsOf = (text: string): string[] => [...new Set([...text.matchAll(/(?<![\w-])(--[a-z][a-z-]+|-o)\b/g)].map(([, name]) => name))].sort();
    const usage = read('bin/watch-args.mjs');
    expect(optionsOf(rowsUnder(read('docs/watch.md'), 'Options').join(' '))).toEqual(optionsOf(usage.slice(0, usage.indexOf('`;'))));
    const help = execFileSync(process.execPath, [join(root, 'bin/sectile.mjs')], { encoding: 'utf8' });
    const pack = help.slice(0, help.indexOf('sectile watch'));
    expect(optionsOf(rowsUnder(read('docs/moodle.md'), 'Options').join(' '))).toEqual(optionsOf(pack));
  });
});
