// What the built viewer consists of, and the licence of each part. The build writes LICENSES.txt
// from this list and fails when something it bundles or copies has no entry here.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

const LICENCES_FILE = 'LICENSES.txt';

export interface Component {
  name: string;
  licence: string;
  /** The npm package it comes with, when it is one that is bundled into a script. */
  package?: string;
  /** The files of dist/standalone that hold it: names, or folders followed by "/". */
  holds: string[];
  /** Licence files, relative to the repository. */
  texts: string[];
  /** Words before the licence files, for what has no file of its own or needs a remark. */
  note?: string;
}

const PDFJS = 'node_modules/pdfjs-dist';

/** MIT licence with its copyright line, for code that ships without a licence file. */
const mit = (holder: string) => `Copyright (c) ${holder}

Permission is hereby granted, free of charge, to any person obtaining a copy of this software
and associated documentation files (the "Software"), to deal in the Software without
restriction, including without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the
Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or
substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING
BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;

const lit = (name: string): Component => ({
  name: `${name} (Lit)`, licence: 'BSD-3-Clause', package: name,
  holds: ['sectile.js', 'marks.js', 'watch.js'], texts: [`node_modules/${name}/LICENSE`],
});

export const COMPONENTS: readonly Component[] = [
  {
    name: 'sectile', licence: 'MIT', holds: ['sectile.js', 'marks.js', 'edit.js', 'watch.js', 'index.html', 'page.js', LICENCES_FILE],
    texts: ['LICENSE'],
  },
  {
    name: 'PDF.js', licence: 'Apache-2.0', package: 'pdfjs-dist', holds: ['sectile.js', 'pdf.worker.js'],
    texts: [`${PDFJS}/LICENSE`],
  },
  lit('lit'),
  lit('lit-html'),
  lit('lit-element'),
  lit('@lit/reactive-element'),
  {
    name: 'MiniSearch', licence: 'MIT', package: 'minisearch', holds: ['sectile.js'],
    texts: ['node_modules/minisearch/LICENSE.txt'],
  },
  {
    name: 'Brotli decoder (part of PDF.js)', licence: 'MIT', holds: ['pdf.worker.js'], texts: [],
    note: mit('2009, 2010, 2013-2016 by the Brotli Authors; 2017 Google Inc.'),
  },
  {
    name: 'OpenJPEG, JPEG 2000 decoder, as built for PDF.js', licence: 'BSD-2-Clause',
    holds: ['wasm/openjpeg.wasm', 'wasm/openjpeg_nowasm_fallback.js'],
    texts: [`${PDFJS}/wasm/LICENSE_OPENJPEG`, `${PDFJS}/wasm/LICENSE_PDFJS_OPENJPEG`],
  },
  {
    name: 'JBIG2 decoder of PDFium, as built for PDF.js', licence: 'BSD-3-Clause and Apache-2.0',
    holds: ['wasm/jbig2.wasm', 'wasm/jbig2_nowasm_fallback.js'],
    texts: [`${PDFJS}/wasm/LICENSE_JBIG2`, `${PDFJS}/wasm/LICENSE_PDFJS_JBIG2`],
  },
  {
    name: 'qcms, colour management, as built for PDF.js', licence: 'MIT', holds: ['wasm/qcms_bg.wasm'],
    texts: [`${PDFJS}/wasm/LICENSE_QCMS`, `${PDFJS}/wasm/LICENSE_PDFJS_QCMS`],
  },
  {
    name: 'Foxit fonts', licence: 'BSD-3-Clause', holds: ['standard_fonts/Foxit'],
    texts: [`${PDFJS}/standard_fonts/LICENSE_FOXIT`],
  },
  {
    name: 'Liberation fonts', licence: 'GPL-2.0 with font exception', holds: ['standard_fonts/LiberationSans-'],
    texts: [`${PDFJS}/standard_fonts/LICENSE_LIBERATION`],
    note: 'The fonts are shipped unchanged, as PDF.js has them. Their source: https://github.com/liberationfonts',
  },
  { name: 'Adobe character maps', licence: 'BSD-3-Clause', holds: ['cmaps/'], texts: [`${PDFJS}/cmaps/LICENSE`] },
  { name: 'ICC colour profile', licence: 'CC0-1.0', holds: ['iccs/'], texts: [`${PDFJS}/iccs/LICENSE`] },
];

/** The licence files that lie in the copied folders themselves. */
const isLicenceFile = (file: string) => /(^|\/)LICENSE[^/]*$/.test(file);

/** The files of the built viewer that no component holds. */
export function unlisted(files: readonly string[], components: readonly Component[] = COMPONENTS): string[] {
  const held = (file: string) => components.some(({ holds }) => holds.some((part) =>
    file === part || (/[/-]$|Foxit$/.test(part) && file.startsWith(part))));
  return files.filter((file) => !isLicenceFile(file) && !held(file));
}

/** The npm packages among the modules of a bundle that no component names. */
export function unknownPackages(ids: readonly string[], components: readonly Component[] = COMPONENTS): string[] {
  const known = new Set(components.map((component) => component.package));
  const found = ids.flatMap((id) => {
    // The last "node_modules" names the package the module belongs to.
    const match = /.*node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(id.replaceAll('\\', '/'));
    return match ? [match[1]!] : [];
  });
  return [...new Set(found)].filter((name) => !known.has(name)).sort();
}

/** The text of LICENSES.txt, from the licence files of what is installed. */
export function licenceText(root: string): string {
  const read = (path: string) => readFileSync(join(root, path), 'utf8').replace(/\r\n/g, '\n').trimEnd();
  const version = (component: Component) => component.package
    ? ` ${(JSON.parse(read(`node_modules/${component.package}/package.json`)) as { version: string }).version}`
    : '';
  const rule = '='.repeat(78);
  const overview = COMPONENTS.map((c) => `- ${c.name}${version(c)}: ${c.licence}`).join('\n');
  const sections = COMPONENTS.map((c) => [
    rule, `${c.name}${version(c)}`, `Licence: ${c.licence}`, `In: ${c.holds.filter((part) => part !== LICENCES_FILE).join(', ')}`, rule,
    ...(c.note ? ['', c.note] : []),
    ...c.texts.flatMap((path) => ['', read(path)]),
  ].join('\n'));
  return `Licences of sectile and of everything shipped with it\n\n${overview}\n\n${sections.join('\n\n')}\n`;
}

/** The comment at the top of a built script. */
export const banner = `/*! sectile, MIT licence. The licences of sectile and of all that is bundled here: ${LICENCES_FILE} beside this file. */`;

/** Fails the build when a script bundles a package that has no entry. */
export function checkBundled(): Plugin {
  return {
    name: 'sectile-check-licences',
    generateBundle(_options, bundle) {
      const ids = Object.values(bundle).flatMap((chunk) => chunk.type === 'chunk'
        ? Object.entries(chunk.modules).filter(([, module]) => module.renderedLength > 0).map(([id]) => id)
        : []);
      const unknown = unknownPackages(ids);
      if (unknown.length > 0) this.error(`no licence entry in scripts/licences.ts for: ${unknown.join(', ')}`);
    },
  };
}

/** Writes LICENSES.txt into the built viewer, after checking that each file there has an entry. */
export function writeLicences(root: string, out: string): void {
  const files = readdirSync(out, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(out.length + 1).replaceAll('\\', '/'));
  const missing = unlisted(files);
  if (missing.length > 0) throw new Error(`no licence entry in scripts/licences.ts for: ${missing.join(', ')}`);
  writeFileSync(join(out, LICENCES_FILE), licenceText(root));
}
