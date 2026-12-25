import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { COMPONENTS, licenceText, unknownPackages, unlisted } from '../../scripts/licences.js';

const root = fileURLToPath(new URL('../../', import.meta.url));

/** Installed with the dependencies, but in no built script: types, and a stand-in for Node. */
const NOT_BUNDLED = ['@lit-labs/ssr-dom-shim', '@types/trusted-types'];

/** The packages a user of sectile gets with it: what package-lock.json marks neither dev nor optional. */
function runtimePackages(): string[] {
  const lock = JSON.parse(readFileSync(`${root}package-lock.json`, 'utf8')) as {
    packages: Record<string, { dev?: boolean; optional?: boolean; devOptional?: boolean }>;
  };
  return Object.entries(lock.packages)
    .filter(([path, p]) => path && !p.dev && !p.optional && !p.devOptional)
    .map(([path]) => path.replace(/.*node_modules\//, ''));
}

describe('licences', () => {
  it('have an entry for each package sectile depends on', () => {
    const packages = runtimePackages().filter((name) => !NOT_BUNDLED.includes(name));
    expect(packages).toContain('lit-html');
    expect(unknownPackages(packages.map((name) => `${root}node_modules/${name}/index.js`))).toEqual([]);
  });

  it('name what is bundled or copied without one', () => {
    expect(unknownPackages([`${root}node_modules/left-pad/index.js`, `${root}src/index.ts`, `${root}node_modules/lit/index.js`]))
      .toEqual(['left-pad']);
    expect(unlisted(['sectile.js', 'wasm/quickjs-eval.wasm', 'wasm/jbig2.wasm', 'cmaps/a.bcmap', 'standard_fonts/Other.ttf',
      'standard_fonts/FoxitFixed.pfb', 'standard_fonts/LICENSE_FOXIT'])).toEqual(['wasm/quickjs-eval.wasm', 'standard_fonts/Other.ttf']);
  });

  it('are all in the one text, with sectile itself', () => {
    const text = licenceText(root);
    for (const component of COMPONENTS) expect(text).toContain(component.name);
    // sectile (MIT), PDF.js, Lit, MiniSearch and a decoder.
    for (const words of ['Thomas Hutzelmann', 'Apache License', 'Google LLC', 'Luca Ongaro', 'The PDFium Authors', 'PDF.js']) {
      expect(text).toContain(words);
    }
  });
});
