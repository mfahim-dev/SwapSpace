import { describe, expect, it } from 'vitest'
import { formatShortDate } from './format'

describe('formatShortDate', () => {
  const now = new Date('2026-11-09T12:00:00Z')

  it('drops the year for this year, so card footers stay on one line', () => {
    expect(formatShortDate('2026-11-08T10:00:00Z', now)).toBe('8 Nov')
  })

  it('keeps the year for other years', () => {
    expect(formatShortDate('2025-12-30T10:00:00Z', now)).toBe('30 Dec 2025')
  })
})
