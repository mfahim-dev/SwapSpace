import { afterEach, describe, expect, it } from 'vitest'
import { ANALYTICS_SCRIPT, startAnalytics } from './analytics'

const beacon = () => document.querySelectorAll(`script[src="${ANALYTICS_SCRIPT}"]`)

afterEach(() => {
  beacon().forEach((s) => s.remove())
})

describe('startAnalytics', () => {
  it('does nothing without a token or outside production', () => {
    startAnalytics(undefined, true)
    startAnalytics('token', false)
    expect(beacon()).toHaveLength(0)
  })

  it('adds the cookieless beacon once, following page changes', () => {
    startAnalytics('token', true)
    startAnalytics('token', true)
    expect(beacon()).toHaveLength(1)
    const script = beacon()[0] as HTMLScriptElement
    expect(JSON.parse(script.dataset.cfBeacon!)).toEqual({ token: 'token', spa: true })
  })
})
