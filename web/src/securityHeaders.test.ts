/// <reference types="node" />
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// The Content-Security-Policy in vercel.json allows the theme script in index.html by its
// SHA-256 hash. Editing that script changes the hash, and the live site would then block it
// (dark-mode users get a white flash). This test catches that before it ships.

const read = (file: string) => readFileSync(resolve(process.cwd(), file), 'utf8')

function csp(): string {
  const vercel = JSON.parse(read('vercel.json')) as {
    headers: { source: string; headers: { key: string; value: string }[] }[]
  }
  const all = vercel.headers.find((h) => h.source === '/(.*)')!
  return all.headers.find((h) => h.key === 'Content-Security-Policy')!.value
}

describe('security headers', () => {
  it('allows every inline script in index.html by its hash', () => {
    const scripts = [...read('index.html').matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1])
    expect(scripts.length).toBeGreaterThan(0)
    for (const body of scripts) {
      const hash = `'sha256-${createHash('sha256').update(body).digest('base64')}'`
      expect(csp(), 'Update the hash in vercel.json after editing the inline script').toContain(hash)
    }
  })

  it('never allows unsafe inline or eval scripts', () => {
    const scriptSrc = csp()
      .split(';')
      .find((d) => d.trim().startsWith('script-src'))!
    expect(scriptSrc).not.toContain("'unsafe-inline'")
    expect(scriptSrc).not.toContain("'unsafe-eval'")
    expect(csp()).toContain("frame-ancestors 'none'")
  })

  it('lets crash reports reach Sentry (US or EU region) and nothing else new', () => {
    const connectSrc = csp()
      .split(';')
      .find((d) => d.trim().startsWith('connect-src'))!
    expect(connectSrc).toContain('https://*.ingest.sentry.io')
    expect(connectSrc).toContain('https://*.ingest.de.sentry.io')
    expect(connectSrc).not.toContain('*.sentry.io ') // never the whole sentry.io domain
  })
})
