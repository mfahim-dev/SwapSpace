// The only two Sentry functions we use. Loaded with import() by errorTracking.ts, and named
// one by one so the bundler leaves the rest of the SDK (replay, feedback, tracing) out.
export { captureException, init } from '@sentry/react'
