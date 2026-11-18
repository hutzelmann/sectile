import { defineConfig } from 'vite';

// Library build: the element and the headless core as ES modules, dependencies external.
export default defineConfig({
  build: {
    outDir: 'dist/lib',
    emptyOutDir: true,
    sourcemap: true,
    lib: {
      entry: { sectile: 'src/index.ts', core: 'src/core/index.ts', reader: 'src/reader.ts' },
      formats: ['es'],
    },
    rolldownOptions: {
      external: [/^lit($|\/)/, /^pdfjs-dist($|\/)/, 'minisearch'],
    },
  },
});
