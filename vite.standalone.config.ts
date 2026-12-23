import { cpSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const root = import.meta.dirname;
const out = resolve(root, 'dist/standalone');
const pdfjs = resolve(root, 'node_modules/pdfjs-dist');

/** Copies the page and the PDF.js worker and decoder files beside the bundle, under plain names. */
function copyStandaloneFiles(): Plugin {
  return {
    name: 'sectile-copy-standalone-files',
    apply: 'build',
    closeBundle() {
      cpSync(resolve(root, 'standalone/index.html'), resolve(out, 'index.html'));
      cpSync(resolve(root, 'standalone/page.js'), resolve(out, 'page.js'));
      // ".js", not ".mjs": Moodle serves ".mjs" as plain text, which browsers refuse to run.
      cpSync(resolve(pdfjs, 'build/pdf.worker.min.mjs'), resolve(out, 'pdf.worker.js'));
      mkdirSync(resolve(out, 'wasm'), { recursive: true });
      // The "nowasm" scripts are what PDF.js falls back to when a host serves ".wasm" with a
      // content type that browsers refuse to compile (Moodle does).
      const decoders = ['openjpeg.wasm', 'openjpeg_nowasm_fallback.js', 'jbig2.wasm', 'jbig2_nowasm_fallback.js', 'qcms_bg.wasm'];
      for (const name of decoders) {
        cpSync(resolve(pdfjs, 'wasm', name), resolve(out, 'wasm', name));
      }
      cpSync(resolve(pdfjs, 'standard_fonts'), resolve(out, 'standard_fonts'), { recursive: true });
      cpSync(resolve(pdfjs, 'iccs'), resolve(out, 'iccs'), { recursive: true });
      // For CJK text in fonts that are not embedded; fetched only when a PDF names such a map.
      cpSync(resolve(pdfjs, 'cmaps'), resolve(out, 'cmaps'), { recursive: true });
      cpSync(resolve(pdfjs, 'LICENSE'), resolve(out, 'LICENSE-pdfjs.txt'));
      cpSync(resolve(root, 'LICENSE'), resolve(out, 'LICENSE-sectile.txt'));
    },
  };
}

// Standalone build: the element with all it needs in one script, sectile.js, beside the page
// that uses it. Everything is relative and no file name is hashed. sectile.js alone, with
// pdf.worker.js beside it, is also what another page loads to embed the element.
export default defineConfig({
  plugins: [copyStandaloneFiles()],
  build: {
    outDir: out,
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
    lib: {
      entry: resolve(root, 'src/index.ts'),
      formats: ['es'],
      fileName: () => 'sectile.js',
    },
    rolldownOptions: {
      output: { codeSplitting: false },
    },
  },
});
