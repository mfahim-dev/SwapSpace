import type { Match } from '../api/matches'
import { makeListing } from './listingFixtures'

// Fictional suggestion: Sara's need "SQL joins help" + Ali's "SQL help for beginners".
export const NEED_ID = '4a5b6c7d-8e9f-4a0b-9c1d-2e3f4a5b6c71'
export const ALI_ID = '5c2e8f1a-3b4d-4a6e-8f9a-1b2c3d4e5f60'

export function makeMatch(overrides: Partial<Match> = {}): Match {
  return {
    need: { id: NEED_ID, title: 'SQL joins help' },
    listing: makeListing({
      owner: { id: ALI_ID, displayName: 'Ali K.' },
      viewerCan: { edit: false, archive: false, report: true },
    }),
    kind: 'relevant',
    mutual: null,
    score: 99,
    reason: 'Matches your need for “SQL joins help”',
    signals: [
      { code: 'category', label: 'Same category', detail: 'Both are in Databases', points: 40 },
      {
        code: 'type',
        label: 'Type fits',
        detail: 'You asked for skill or help, and this is skill or help',
        points: 20,
      },
      { code: 'mode', label: 'Exchange mode fits', detail: "It's offered as free help, which you accept", points: 15 },
      { code: 'campus', label: 'Same campus', detail: "You're both at Dhamtour", points: 5 },
    ],
    ...overrides,
  }
}

export const matchPage = (items: Match[], extra = {}) => ({
  items,
  page: 1,
  limit: 20,
  total: items.length,
  totalPages: 1,
  ...extra,
})
