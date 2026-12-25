import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { banner, checkBundled } from './scripts/licences.ts';

const root = import.meta.dirname;

// The page's script of `sectile watch` as one file beside the standalone viewer. Loaded only by
// a page that the server serves; what the viewer itself can do it takes from sectile.js.
export default defineConfig({
  plugins: [checkBundled()],
  build: {
    outDir: resolve(root, 'dist/standalone'),
    emptyOutDir: false,
    lib: {
      entry: resolve(root, 'src/watch/page/index.js'),
      formats: ['es'],
      fileName: () => 'watch.js',
    },
    rolldownOptions: {
      external: ['./sectile.js'],
      output: { codeSplitting: false, banner },
    },
  },
});
