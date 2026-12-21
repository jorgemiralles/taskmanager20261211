// @ts-check
const { defineConfig, devices } = require('@playwright/test');
const { defineBddConfig } = require('playwright-bdd');

const testDir = defineBddConfig({
  features: 'specs/**/*.feature',
  steps: 'e2e/steps/*.js',
});

const PORT = 8000;
// Generated tests of specs/api/api.feature: they need no browser and run once, in the `api` project.
const API_TESTS = /specs[\\/]api[\\/]/;

module.exports = defineConfig({
  testDir,
  // All tests share one database that is emptied before each test, so run them one at a time.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'api', testMatch: API_TESTS },
    { name: 'chromium', testIgnore: API_TESTS, use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', testIgnore: API_TESTS, use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', testIgnore: API_TESTS, use: { ...devices['Desktop Safari'] } },
  ],
  // The Node server serves both the web app and the API (needs PostgreSQL, see e2e/run.sh).
  webServer: {
    command: 'node server/src/index.js',
    url: `http://localhost:${PORT}/api/tasks`,
    env: { PORT: String(PORT) },
    reuseExistingServer: !process.env.CI,
  },
});
