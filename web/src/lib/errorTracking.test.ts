import type { Event } from '@sentry/react'
import { describe, expect, it } from 'vitest'
import { maskText, routeOf, scrubEvent, startErrorTracking } from './errorTracking'

describe('error tracking: privacy scrubbing (docs/error-tracking.md)', () => {
  it('masks emails, tokens and numbers', () => {
    expect(maskText('Hi sp24-bcs-084@cuiatd.edu.pk')).toBe('Hi [email]')
    expect(maskText('t=eyJhbGciOi.eyJzdWIiOi.c2ln')).toBe('t=[token]')
    expect(maskText('call +92 300 1234567')).toBe('call [number]')
  })

  it('drops query strings and ids from page and request URLs (search words stay private)', () => {
    expect(routeOf('https://swapspace.page/listings/3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b?q=notes#x')).toBe(
      'https://swapspace.page/listings/:id',
    )
  })

  it('removes the user and everything but the page from the request, and cleans breadcrumbs', () => {
    const event: Event = {
      user: { email: 'sara.test@cuiatd.edu.pk', ip_address: '1.2.3.4' },
      request: { url: 'https://swapspace.page/listings?q=calculator', headers: { cookie: 'a=1' } },
      exception: { values: [{ type: 'TypeError', value: 'x is undefined for ali.test@cuiatd.edu.pk' }] },
      breadcrumbs: [
        { category: 'fetch', data: { url: 'https://api.swapspace.page/api/v1/listings?q=calculator', method: 'GET' } },
        { category: 'navigation', data: { from: '/listings?q=calculator', to: '/profile' } },
      ],
    }

    const out = scrubEvent(event)

    expect(out.user).toBeUndefined()
    expect(out.request).toEqual({ url: 'https://swapspace.page/listings' })
    expect(out.exception!.values![0]!.value).toBe('x is undefined for [email]')
    expect(JSON.stringify(out)).not.toMatch(/calculator|cuiatd|cookie/)
  })

  it('stays off without a DSN and in development', () => {
    expect(startErrorTracking(undefined, true)).toBe(false)
    expect(startErrorTracking('https://k@o0.ingest.de.sentry.io/1', false)).toBe(false)
  })
})
