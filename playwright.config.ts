import { readFileSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// SECTILE_PORT gives a run its own port, when another one uses the usual one.
const port = Number(process.env.SECTILE_PORT || 4174);

// Before a merge, Firefox repeats only the spec files where the browsers can differ (scripts/tiers.mjs sets the tier).
const tiers: { chromiumOnly: string[] } = JSON.parse(readFileSync(new URL('test/tiers.json', import.meta.url), 'utf8'));
const chromiumOnly = process.env.SECTILE_TIER === 'merge' ? tiers.chromiumOnly.map((spec) => `**/${spec}.spec.ts`) : [];

export default defineConfig({
  testDir: 'test/smoke',
  fullyParallel: true,
  // When to give up, not how fast something must be: a step that takes half a second alone took more than
  // the usual 5 s in Firefox beside seven other workers on a busy machine. Tests that hold a speed set their own limit.
  expect: { timeout: 15000 },
  // On GitHub one slow moment does not hold back the page: a test that passes at the second try is reported as flaky.
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : [['list']],
  // On GitHub a failed first try leaves its trace, also where the second passes: what failed now and then
  // can then be looked into. The job uploads what is there.
  use: {
    baseURL: `http://127.0.0.1:${port}/`, viewport: { width: 1280, height: 800 },
    // Without screenshots and sources, which make a run slower and are not needed to see what happened.
    trace: process.env.CI ? { mode: 'retain-on-first-failure', screenshots: false, sources: false } : 'off',
  },
  webServer: {
    command: `node test/serve.mjs ${port}`,
    url: `http://127.0.0.1:${port}/`,
    reuseExistingServer: false,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    // The packed folder is the same files again, and the watch server is tested for itself: one browser is enough.
    // Without Firefox's own notice of the full screen: it lies over the top of the window and takes a
    // click there, the one on its "Exit full screen" too, as it slides away some three seconds in.
    {
      name: 'firefox', testIgnore: [/(pack|watch)\.spec/, ...chromiumOnly],
      use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 800 }, launchOptions: { firefoxUserPrefs: { 'full-screen-api.warning.timeout': 0 } } },
    },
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
