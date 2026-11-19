import * as Sentry from "@sentry/node";
import { env } from "../config/env.js";

// Crash reports to Sentry (docs/error-tracking.md). Only UNEXPECTED errors (our 500s and
// crashes) are sent: a 400/403/404/409 is the API working as designed, not a bug.
// Privacy first: no request bodies, headers, cookies, query strings, IPs or user data leave
// the server, and emails / tokens / phone numbers are masked in error messages.

let enabled = false;

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const JWT = /eyJ[\w-]+\.[\w-]+\.[\w-]+/g;
const PHONE = /\+?\d[\d\s-]{8,}\d/g;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

export function maskText(text: string): string {
  return text.replace(JWT, "[token]").replace(EMAIL, "[email]").replace(PHONE, "[number]");
}

// "/api/v1/listings/3f2a…?q=sql" -> "/api/v1/listings/:id": groups reports by route and
// drops what students typed into searches.
export function routeOf(url: string): string {
  return url.split("?")[0]!.replace(UUID, ":id");
}

export function scrubEvent<T extends Sentry.Event>(event: T): T {
  delete event.user;
  delete event.server_name;
  if (event.request) {
    event.request = {
      method: event.request.method,
      url: event.request.url ? routeOf(event.request.url) : undefined,
    };
  }
  if (event.message) event.message = maskText(event.message);
  for (const exception of event.exception?.values ?? []) {
    if (exception.value) exception.value = maskText(exception.value);
  }
  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs.map((crumb) => ({
      ...crumb,
      message: crumb.message ? maskText(crumb.message) : crumb.message,
      // Outgoing calls (Supabase, Brevo): keep method + host + path, never query strings.
      data: crumb.data?.url ? { ...crumb.data, url: routeOf(String(crumb.data.url)) } : undefined,
    }));
  }
  return event;
}

export function initErrorTracking(): boolean {
  if (!env.SENTRY_DSN || env.NODE_ENV === "test") return false;
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.NODE_ENV,
    release: env.RENDER_GIT_COMMIT,
    // Sentry 11 collects user info, cookies, headers, bodies and query strings by default:
    // switch every one off. scrubEvent below is the second layer.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    // Errors only: no performance tracing (keeps the free plan's quota for real problems).
    tracesSampleRate: 0,
    maxBreadcrumbs: 30,
    beforeSend: (event) => scrubEvent(event),
  });
  enabled = true;
  return true;
}

// Called by the central error handler for 500s, and by background work that can't answer
// a request (the exchange emails).
export function reportError(error: unknown, context: { method?: string; route?: string; where?: string } = {}): void {
  if (!enabled) return;
  Sentry.withScope((scope) => {
    if (context.method) scope.setTag("method", context.method);
    if (context.route) scope.setTag("route", routeOf(context.route));
    if (context.where) scope.setTag("where", context.where);
    Sentry.captureException(error);
  });
}
