import { CF_ANALYTICS_TOKEN } from '../config'

// Cloudflare Web Analytics: counts page views, where visitors come from, and page speed.
// It sets NO cookies and keeps no per-person profile, so the site still needs no cookie
// banner. It follows React Router's page changes itself ("spa": true).
//
// Off unless VITE_CF_ANALYTICS_TOKEN is set, and never in development (your own clicks
// while building would skew the numbers we use in the HCI report).

export const ANALYTICS_SCRIPT = 'https://static.cloudflareinsights.com/beacon.min.js'

export function startAnalytics(token = CF_ANALYTICS_TOKEN, production = import.meta.env.PROD): void {
  if (!token || !production) return
  if (document.querySelector(`script[src="${ANALYTICS_SCRIPT}"]`)) return
  const script = document.createElement('script')
  script.src = ANALYTICS_SCRIPT
  script.defer = true
  script.dataset.cfBeacon = JSON.stringify({ token, spa: true })
  document.head.appendChild(script)
}
