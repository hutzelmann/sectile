import { readFileSync, readdirSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/** What the files of a folder may import. `typeOnly` is allowed in `import type` alone. */
interface Rule { files: RegExp; allow: RegExp[]; typeOnly?: RegExp[] }

const CORE = /^src\/core\//;
const PDF = /^src\/pdf\//;
const PDFJS = /^pdfjs-dist($|\/)/;
const LIT = /^lit($|\/)/;
const MARKS = /^src\/marks\//;
const WATCH = /^src\/watch\//;
const EDIT = /^src\/edit\//;
const CONTRACT = /^src\/viewer\/extension\.js$/;

const RULES: readonly Rule[] = [
  // Pure logic: no user interface, no PDF library.
  { files: CORE, allow: [CORE, /^minisearch$/] },
  { files: PDF, allow: [CORE, PDF, PDFJS] },
  // The contract: what an extension sees of the viewer.
  { files: /^src\/viewer\/extension\.ts$/, allow: [], typeOnly: [/^src\/core\/model\.js$/] },
  // An extension: the pure logic, itself, and only the types of what it plugs into.
  { files: MARKS, allow: [CORE, MARKS, LIT], typeOnly: [CONTRACT] },
  // Editing sections: an extension.
  { files: EDIT, allow: [CORE, EDIT, LIT], typeOnly: [CONTRACT] },
  // The watch part: as an extension.
  { files: WATCH, allow: [CORE, WATCH, LIT], typeOnly: [CONTRACT] },
  { files: /^src\/viewer\//, allow: [CORE, PDF, /^src\/viewer\//, LIT, PDFJS] },
  // The entries of the package.
  { files: /^src\/[^/]+$/, allow: [/^src\//] },
];

const root = fileURLToPath(new URL('../../', import.meta.url));

/** `import … from 'x'`, `export … from 'x'`, `import 'x'` and `import('x')`, over any number of lines. */
const SPECIFIER = /^[ \t]*(import|export)\b(\s+type\b)?[^;'"]*?\bfrom\s*['"]([^'"]+)['"]|^[ \t]*import\s*['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)/gm;

function forbidden(file: string, source: string): string[] {
  const rule = RULES.find(({ files }) => files.test(file));
  if (!rule) return [`${file}: no rule covers this file; add its folder to RULES`];
  const found: string[] = [];
  for (const [, , type, from, bare, dynamic] of source.matchAll(SPECIFIER)) {
    const specifier = from ?? bare ?? dynamic;
    const target = specifier.startsWith('.') ? posix.join(posix.dirname(file), specifier) : specifier;
    const allowed = [...rule.allow, ...(type ? rule.typeOnly ?? [] : [])];
    if (!allowed.some((pattern) => pattern.test(target))) found.push(`${file} must not import '${specifier}'`);
  }
  return found;
}

describe('import boundaries', () => {
  it('holds every file under src to the rules', () => {
    const files = readdirSync(`${root}src`, { recursive: true, encoding: 'utf8' })
      .filter((name) => name.endsWith('.ts'))
      .map((name) => `src/${name.replaceAll('\\', '/')}`);
    expect(files.length).toBeGreaterThan(0);
    expect(files.flatMap((file) => forbidden(file, readFileSync(root + file, 'utf8')))).toEqual([]);
  });

  it('reads every form of import', () => {
    const source = "import 'lit';\nimport {\n  a,\n} from '../viewer/a.js';\nexport * from '../pdf/b.js';\nconst c = await import('pdfjs-dist');\n";
    expect(forbidden('src/core/x.ts', source)).toHaveLength(4);
  });
});
