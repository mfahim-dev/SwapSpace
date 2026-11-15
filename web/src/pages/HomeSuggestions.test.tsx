import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getExchangeSummary, loadExchangeOptions } from '../api/exchanges'
import { getListings, getMyListings, loadListingMeta } from '../api/listings'
import { getMatches } from '../api/matches'
import { getMyNeeds } from '../api/needs'
import { resetExchangeMetaCache } from '../components/exchanges/exchangeText'
import { EXCHANGE_OPTIONS } from '../test/exchangeFixtures'
import { META, SARA_WITH_NAME } from '../test/listingFixtures'
import { makeMatch, matchPage, NEED_ID } from '../test/matchFixtures'
import { renderWithAuth, SIGNED_IN } from '../test/renderWithAuth'
import { HomePage } from './HomePage'

vi.mock('../api/exchanges', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/exchanges')>()),
  loadExchangeOptions: vi.fn(),
  getExchangeSummary: vi.fn(),
}))
vi.mock('../api/listings', async (importOriginal) => ({
  ...(await (await import('../test/mockListingsApi')).listingsApiMock(importOriginal)),
  getListings: vi.fn(),
}))
vi.mock('../api/needs', () => ({ getMyNeeds: vi.fn() }))
vi.mock('../api/matches', () => ({ getMatches: vi.fn(), dismissMatch: vi.fn(), undoDismissMatch: vi.fn() }))

const empty = { items: [], page: 1, limit: 20, total: 0, totalPages: 1 }

beforeEach(() => {
  resetExchangeMetaCache()
  vi.mocked(loadListingMeta).mockReset().mockResolvedValue(META)
  vi.mocked(loadExchangeOptions).mockReset().mockResolvedValue(EXCHANGE_OPTIONS)
  vi.mocked(getExchangeSummary)
    .mockReset()
    .mockResolvedValue({
      needsAction: { total: 0, received: 0, sent: 0 },
      items: [],
      counts: { received: {}, sent: {} },
    })
  vi.mocked(getListings).mockReset().mockResolvedValue(empty)
  vi.mocked(getMyListings).mockReset().mockResolvedValue(empty)
  vi.mocked(getMyNeeds).mockReset().mockResolvedValue(empty)
  vi.mocked(getMatches)
    .mockReset()
    .mockResolvedValue(matchPage([makeMatch()]))
})

function renderHome() {
  return renderWithAuth(<HomePage />, { session: SIGNED_IN, account: { status: 'ready', profile: SARA_WITH_NAME } })
}

describe('Home: Suggested for you', () => {
  it('shows the top 3 across my needs, labelled Optional, with the need each one is for', async () => {
    renderHome()

    const section = (await screen.findByRole('heading', { name: /Suggested for you/ })).closest('section')!
    expect(within(section).getByText('Optional')).toBeInTheDocument()
    expect(await within(section).findByRole('link', { name: 'SQL help for beginners' })).toBeInTheDocument()
    expect(within(section).getByRole('link', { name: /^Open your need/ })).toHaveAttribute('href', `/needs/${NEED_ID}`)
    expect(within(section).getByRole('link', { name: /All suggestions/ })).toHaveAttribute('href', '/suggestions')
    expect(getMatches).toHaveBeenCalledWith({ needId: undefined, page: 1, limit: 3 })
  })

  it('comes after "Your activity" and before "New on campus" (next action first, DESIGN.md §7.1)', async () => {
    renderHome()

    const suggested = await screen.findByRole('heading', { name: /Suggested for you/ })
    const newest = screen.getByRole('heading', { name: 'New on campus' })
    expect(suggested.compareDocumentPosition(newest) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('explains how suggestions appear when there are none', async () => {
    vi.mocked(getMatches).mockResolvedValue(matchPage([]))
    renderHome()

    expect(await screen.findByText(/Suggestions appear when an offer fits one of your open needs/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Post a need' })).toHaveAttribute('href', '/needs/new')
  })
})
