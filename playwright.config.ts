// The demo pages are static HTML and CSS served by demo/serve.mjs, so a full run needs no
// database, no API and no build step.
//
//   npm test                        every browser
//   npm test -- --project=chromium  one browser
//   npm run report                  the last HTML report

import { defineConfig, devices } from '@playwright/test'

const ci = !!process.env.CI
const port = Number(process.env.PORT ?? 4173)
const baseURL = `http://127.0.0.1:${port}`

export default defineConfig({
  testDir: './tests',
  outputDir: './.results',
  fullyParallel: true,
  forbidOnly: ci,
  // One retry on CI so that trace: 'on-first-retry' has a retry to record. The pages are static,
  // so a test that passes once passes every time; a retry here means a real difference.
  retries: ci ? 1 : 0,
  workers: ci ? 2 : undefined,
  timeout: 20_000,
  expect: { timeout: 5_000 },
  reporter: ci
    ? [['html', { outputFolder: '.report', open: 'never' }], ['github'], ['list']]
    : [['html', { outputFolder: '.report', open: 'never' }], ['list']],

  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure'
  },

  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } }
  ],

  webServer: {
    command: 'node demo/serve.mjs',
    env: { PORT: String(port) },
    url: `${baseURL}/correct.html`,
    reuseExistingServer: !ci,
    timeout: 20_000
  }
})
