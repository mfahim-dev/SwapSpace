import { defineConfig, devices } from '@playwright/test'
import { FAKE_API_ORIGIN, FAKE_SUPABASE_URL } from './a11y/fakeApi'

// The accessibility check (a11y/README.md): the real website, a fake API, no database.
// Separate from playwright.config.ts, which needs api/.env and the live database.

const WEB_PORT = 5198
export const A11Y_WEB_ORIGIN = `http://localhost:${WEB_PORT}`

// Playwright's own browser is used when installed (npx playwright install chromium). Where a
// different Chromium is already on the machine, point CHROMIUM_PATH at it.
const executablePath = process.env.CHROMIUM_PATH || undefined

export default defineConfig({
  testDir: './a11y',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: 4, // 88 small checks; more browsers at once only competes for memory
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report-a11y' }]],
  outputDir: 'test-results-a11y',
  use: {
    baseURL: A11Y_WEB_ORIGIN,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: { executablePath },
    // Animations off, so contrast is measured on final colours, not halfway through a fade-in
    contextOptions: { reducedMotion: 'reduce' },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } } },
    // 390px: the phone width the landing and the exchange path are designed for (DESIGN.md)
    {
      name: 'phone',
      use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
    },
  ],
  webServer: {
    command: `npx vite --port ${WEB_PORT} --strictPort`,
    cwd: '../web',
    url: A11Y_WEB_ORIGIN,
    reuseExistingServer: false,
    timeout: 60_000,
    // Fake addresses: the test answers them itself (a11y/fakeApi.ts). Turnstile and Sentry off.
    env: {
      VITE_API_ORIGIN: FAKE_API_ORIGIN,
      VITE_SUPABASE_URL: FAKE_SUPABASE_URL,
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fake_for_a11y_check',
      VITE_TURNSTILE_SITE_KEY: '',
      VITE_SENTRY_DSN: '',
      VITE_CF_ANALYTICS_TOKEN: '',
    },
  },
})
