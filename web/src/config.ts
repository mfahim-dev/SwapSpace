// Where the API lives. Set VITE_API_ORIGIN in .env.local to override.
export const API_ORIGIN: string = import.meta.env.VITE_API_ORIGIN ?? 'http://localhost:4000'
export const API_BASE_URL = `${API_ORIGIN}/api/v1`

// Supabase Auth (sign up, log in, email confirmation). Both values are PUBLIC by design:
// the publishable key can only do what Supabase allows anonymous visitors to do, and every
// table has RLS on, so it can't read our data. Secrets never go in VITE_ variables.
export const SUPABASE_URL: string | undefined = import.meta.env.VITE_SUPABASE_URL || undefined
export const SUPABASE_PUBLISHABLE_KEY: string | undefined = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || undefined

// Cloudflare Turnstile bot check on sign-up / log-in (public site key; off when unset).
export const TURNSTILE_SITE_KEY: string | undefined = import.meta.env.VITE_TURNSTILE_SITE_KEY || undefined

// Sentry crash reports (public DSN; off when unset or in development). docs/error-tracking.md
export const SENTRY_DSN: string | undefined = import.meta.env.VITE_SENTRY_DSN || undefined

// The M7 usability questionnaire (anonymous Google Form), linked from the footer. Remove when testing ends.
export const FEEDBACK_FORM_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLSddlI7jkLQTehGXDHMj3spAvOfMrrZeMBkgzElTWLQYw1g_yw/viewform'

// The version shown in the footer. The number comes from web/package.json (bump it there);
// at the v1 release (M8) set package.json to 1.0.0 and RELEASE_STAGE to ''.
export const APP_VERSION: string = __APP_VERSION__
export const RELEASE_STAGE = 'Beta'

// Cloudflare Web Analytics (cookieless page views; off when unset or in development).
export const CF_ANALYTICS_TOKEN: string | undefined = import.meta.env.VITE_CF_ANALYTICS_TOKEN || undefined
