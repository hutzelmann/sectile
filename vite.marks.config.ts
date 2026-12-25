import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { banner, checkBundled } from './scripts/licences.ts';

const root = import.meta.dirname;

// The marks extension as one file beside the standalone viewer, with all it needs inside: a page
// without a build step imports it next to sectile.js.
export default defineConfig({
  plugins: [checkBundled()],
  build: {
    outDir: resolve(root, 'dist/standalone'),
    emptyOutDir: false,
    lib: {
      entry: resolve(root, 'src/marks/index.ts'),
      formats: ['es'],
      fileName: () => 'marks.js',
    },
    rolldownOptions: {
      output: { codeSplitting: false, banner },
    },
  },
});
