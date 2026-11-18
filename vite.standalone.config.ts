import { cpSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const out = resolve(import.meta.dirname, 'dist/standalone');
const pdfjs = resolve(import.meta.dirname, 'node_modules/pdfjs-dist');

/** Copies the PDF.js worker and decoder files beside the bundle, under plain names. */
function copyPdfjsAssets(): Plugin {
  return {
    name: 'sectile-copy-pdfjs-assets',
    apply: 'build',
    closeBundle() {
      // ".js", not ".mjs": some hosts do not serve ".mjs" as JavaScript.
      cpSync(resolve(pdfjs, 'build/pdf.worker.min.mjs'), resolve(out, 'pdf.worker.js'));
      mkdirSync(resolve(out, 'wasm'), { recursive: true });
      for (const name of ['openjpeg.wasm', 'jbig2.wasm', 'qcms_bg.wasm']) {
        cpSync(resolve(pdfjs, 'wasm', name), resolve(out, 'wasm', name));
      }
      cpSync(resolve(pdfjs, 'standard_fonts'), resolve(out, 'standard_fonts'), { recursive: true });
      cpSync(resolve(pdfjs, 'iccs'), resolve(out, 'iccs'), { recursive: true });
      cpSync(resolve(pdfjs, 'LICENSE'), resolve(out, 'LICENSE-pdfjs.txt'));
      cpSync(resolve(import.meta.dirname, 'LICENSE'), resolve(out, 'LICENSE-sectile.txt'));
    },
  };
}

// Standalone build: one page, one script, everything relative, no hashed names.
export default defineConfig({
  root: 'standalone',
  base: './',
  plugins: [copyPdfjsAssets()],
  build: {
    outDir: out,
    emptyOutDir: true,
    modulePreload: false,
    chunkSizeWarningLimit: 1500,
    rolldownOptions: {
      output: {
        entryFileNames: 'sectile.js',
        chunkFileNames: 'sectile-[name].js',
        assetFileNames: '[name][extname]',
        codeSplitting: false,
      },
    },
  },
});
