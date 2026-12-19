// @ts-check
const { defineConfig, devices } = require('@playwright/test');
const { defineBddConfig } = require('playwright-bdd');
const { DATABASE_URL } = require('./e2e/database');

const testDir = defineBddConfig({
  features: 'specs/**/*.feature',
  steps: 'e2e/steps/*.js',
});

// Not the development port, so a running development server is never used for tests.
const BASE_URL = 'http://127.0.0.1:3100';
const API_TESTS = /api\.feature/;

module.exports = defineConfig({
  testDir,
  // All scenarios share one database, which is emptied before each of them.
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'api', testMatch: API_TESTS },
    { name: 'chromium', testIgnore: API_TESTS, use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', testIgnore: API_TESTS, use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', testIgnore: API_TESTS, use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: 'node server/src/index.js',
    env: { DATABASE_URL, HOST: '127.0.0.1', PORT: '3100' },
    url: BASE_URL,
    reuseExistingServer: false,
  },
});
