import { defineConfig, devices } from '@playwright/test'
import { API_ORIGIN, API_PORT, WEB_ORIGIN, WEB_PORT } from './ports'

export default defineConfig({
  testDir: './tests',
  // The local API talks to the Singapore database, so every click waits on a few round trips.
  timeout: 120_000,
  expect: { timeout: 20_000 },
  workers: 1, // one shared pair of accounts: never run two tests at once
  retries: 0, // a flaky end-to-end test should be fixed, not retried until it passes
  reporter: [['list'], ['html', { open: 'never' }]],
  globalSetup: './global-setup.ts',
  globalTeardown: './global-teardown.ts',
  use: {
    baseURL: WEB_ORIGIN,
    trace: 'retain-on-failure', // a step-by-step recording when something breaks (npm run report)
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // The real API from api/ (its .env gives the database + Supabase). Variables set here win
      // over api/.env, because dotenv never overwrites what is already set.
      command: 'npx tsx src/server.ts',
      cwd: '../api',
      url: `${API_ORIGIN}/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        PORT: String(API_PORT),
        WEB_ORIGIN,
        // Lets in the two fictional e2e accounts (example.com). Only this local API does that;
        // the live API keeps refusing them.
        ALLOWED_EMAIL_DOMAINS: 'cuiatd.edu.pk,example.com',
        BREVO_API_KEY: '', // never send emails from a test run
        SENTRY_DSN: '', // test failures aren't production crashes
      },
    },
    {
      // The real website from web/, pointed at the API above.
      command: `npx vite --port ${WEB_PORT} --strictPort`,
      cwd: '../web',
      url: WEB_ORIGIN,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { VITE_API_ORIGIN: API_ORIGIN, VITE_TURNSTILE_SITE_KEY: '' },
    },
  ],
})
