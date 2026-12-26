import { defineConfig } from 'vite';

// Library build: the element and the headless core as ES modules, dependencies external.
export default defineConfig({
  build: {
    outDir: 'dist/lib',
    emptyOutDir: true,
    sourcemap: true,
    lib: {
      entry: {
        sectile: 'src/index.ts', core: 'src/core/index.ts', reader: 'src/reader.ts', marks: 'src/marks/index.ts', edit: 'src/edit/index.ts',
        watch: 'src/watch/index.ts', 'watch-logic': 'src/watch/logic/index.ts',
      },
      formats: ['es'],
    },
    rolldownOptions: {
      external: [/^lit($|\/)/, /^pdfjs-dist($|\/)/, 'minisearch'],
    },
  },
});
