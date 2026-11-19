import type { Event } from '@sentry/react'
import { SENTRY_DSN } from '../config'

// Crash reports to Sentry (docs/error-tracking.md): page crashes and unexpected script
// errors, so the developer hears about them instead of a student giving up on a blank page.
// Off unless VITE_SENTRY_DSN is set, and never in development. Privacy first: no user data,
// cookies, headers, bodies or query strings; emails / tokens / numbers masked in messages.
// No session replay and no performance tracing.
// The SDK (~85 KB gzipped) is loaded ONLY when tracking is on, after the page has started,
// so students never download it otherwise and pages don't wait for it.

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g
const JWT = /eyJ[\w-]+\.[\w-]+\.[\w-]+/g
const PHONE = /\+?\d[\d\s-]{8,}\d/g
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi

export function maskText(text: string): string {
  return text.replace(JWT, '[token]').replace(EMAIL, '[email]').replace(PHONE, '[number]')
}

// "/listings/3f2a…?q=calculator" -> "/listings/:id": groups reports and drops search words.
export function routeOf(url: string): string {
  return url.split('?')[0]!.split('#')[0]!.replace(UUID, ':id')
}

export function scrubEvent<T extends Event>(event: T): T {
  delete event.user
  if (event.request) event.request = { url: event.request.url ? routeOf(event.request.url) : undefined }
  if (event.message) event.message = maskText(event.message)
  for (const exception of event.exception?.values ?? []) {
    if (exception.value) exception.value = maskText(exception.value)
  }
  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs.map((crumb) => {
      const data = crumb.data ? { ...crumb.data } : undefined
      for (const key of ['url', 'from', 'to'] as const) {
        if (data && typeof data[key] === 'string') data[key] = routeOf(data[key])
      }
      return { ...crumb, message: crumb.message ? maskText(crumb.message) : crumb.message, data }
    })
  }
  return event
}

type Sentry = typeof import('./sentryClient')
let sentry: Sentry | null = null
let enabled = false
const waiting: { error: unknown; componentStack?: string }[] = [] // crashes before the SDK arrived

export function startErrorTracking(dsn = SENTRY_DSN, production = import.meta.env.PROD): boolean {
  if (!dsn || !production) return false
  enabled = true
  void import('./sentryClient')
    .then((module) => {
      module.init({
        dsn,
        environment: 'production',
        release: import.meta.env.VITE_VERCEL_GIT_COMMIT_SHA || undefined,
        // Switch off everything Sentry would collect about the person; scrubEvent is the second layer.
        dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
        tracesSampleRate: 0,
        maxBreadcrumbs: 30,
        beforeSend: (event) => scrubEvent(event),
      })
      sentry = module
      for (const crash of waiting.splice(0)) send(crash.error, crash.componentStack)
    })
    .catch(() => {
      enabled = false // blocked by an ad blocker or offline: the site works the same
    })
  return true
}

function send(error: unknown, componentStack?: string) {
  sentry?.captureException(error, componentStack ? { contexts: { react: { componentStack } } } : undefined)
}

// Called by CrashBoundary when a page crashes while drawing.
export function reportCrash(error: unknown, componentStack?: string): void {
  if (!enabled) return
  if (sentry) send(error, componentStack)
  else if (waiting.length < 5) waiting.push({ error, componentStack })
}
