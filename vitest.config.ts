import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // The web page's modules import the built library beside them; the tests read the sources of it.
  resolve: { alias: [{ find: /^\.\/sectile\.js$/, replacement: fileURLToPath(new URL('src/core/index.ts', import.meta.url)) }] },
  test: { include: ['test/unit/**/*.test.ts'], environment: 'node' },
});
