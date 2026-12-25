import { defineConfig, devices } from '@playwright/test';

// Another port for a second run beside this one: SECTILE_TEST_PORT=4175 npx playwright test
const port = Number(process.env.SECTILE_TEST_PORT ?? 4174);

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
    // The packed folder is the same files again, and the watch server is tested for itself: one browser is enough.
    { name: 'firefox', testIgnore: /(pack|watch)\.spec/, use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 800 } } },
    // Safari's engine, as a stand-in for Safari on a desktop and on a phone. It needs
    // libraries most Linux hosts lack, so it runs on request only, in Playwright's container:
    //   podman run --rm -v "$PWD":/work -w /work -e SECTILE_WEBKIT=1 mcr.microsoft.com/playwright:v1.65.1-noble \
    //     npx playwright test --project=webkit --project=mobile-safari
    ...(process.env.SECTILE_WEBKIT ? [
      { name: 'webkit', testIgnore: /(pack|watch)\.spec/, use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 800 } } },
      // The tests written for a narrow viewer, with a phone's screen, touch and user agent.
      { name: 'mobile-safari', testIgnore: /(pack|watch)\.spec/, grep: /narrow (viewer|screen)|phone|390/i, use: { ...devices['iPhone 15'] } },
    ] : []),
  ],
});
