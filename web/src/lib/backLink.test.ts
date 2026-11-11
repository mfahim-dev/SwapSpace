import { describe, expect, it } from 'vitest'
import { backLinkFrom } from './backLink'

describe('backLinkFrom', () => {
  it('names where you came from', () => {
    expect(backLinkFrom('/listings?q=sql&page=2')).toEqual({ to: '/listings?q=sql&page=2', label: 'Back to results' })
    expect(backLinkFrom('/suggestions')).toEqual({ to: '/suggestions', label: 'Back to suggestions' })
    expect(backLinkFrom('/needs/abc?page=2')).toEqual({ to: '/needs/abc?page=2', label: 'Back to suggestions' })
    expect(backLinkFrom('/')).toEqual({ to: '/', label: 'Back to Home' })
  })

  it('ignores anything else (unknown pages, other sites, junk)', () => {
    for (const from of ['/profile', '//evil.example', 'https://evil.example', '', null, 42]) {
      expect(backLinkFrom(from)).toBeNull()
    }
  })
})
