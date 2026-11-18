import { defineConfig, devices } from '@playwright/test';

const port = 4174;

export default defineConfig({
  testDir: 'test/smoke',
  fullyParallel: true,
  reporter: [['list']],
  use: { baseURL: `http://127.0.0.1:${port}/`, viewport: { width: 1280, height: 800 } },
  webServer: {
    command: `node test/serve.mjs ${port}`,
    url: `http://127.0.0.1:${port}/`,
    reuseExistingServer: false,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    // The packed folder is the same files again; one browser is enough for it.
    { name: 'firefox', testIgnore: /pack\.spec/, use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 800 } } },
  ],
});
