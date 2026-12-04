/**
 * playwright.config.ts
 * --------------------
 * Configures Playwright Test for API-only testing (no browsers).
 *
 * The built-in `request` fixture used in our tests is created from the
 * `use` block below, so every request automatically gets:
 *   - the instance URL as baseURL  -> tests only write '/api/now/table/...'
 *   - the Basic Auth header
 *   - JSON Accept / Content-Type headers
 */
import { defineConfig } from '@playwright/test';
import { config, basicAuthHeader } from './config/config';

export default defineConfig({
  testDir: './tests',

  // Every test creates its own data, so tests can safely run in parallel.
  fullyParallel: true,

  // Keep load on a (small) developer instance reasonable.
  //workers: process.env.CI ? 2 : 4,

  // Network hiccups happen; retry once on CI only so local failures stay visible.
  //retries: process.env.CI ? 1 : 0,

  // Fail the CI build if someone accidentally commits test.only().
  //forbidOnly: !!process.env.CI,

  // Developer instances can be slow to wake up.
  timeout: 60_000,
  expect: { timeout: 10_000 },

  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
  ],

  use: {
    baseURL: config.baseUrl,
    extraHTTPHeaders: {
      Authorization: basicAuthHeader(),
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
  },
});
