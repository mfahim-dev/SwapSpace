import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loadListingMeta } from '../api/listings'
import { getMatches } from '../api/matches'
import { getMyNeeds } from '../api/needs'
import { META, makeNeed, SARA_WITH_NAME } from '../test/listingFixtures'
import { makeMatch, matchPage } from '../test/matchFixtures'
import { renderWithAuth, SIGNED_IN } from '../test/renderWithAuth'
import { SuggestionsPage } from './SuggestionsPage'

vi.mock('../api/listings', async (importOriginal) =>
  (await import('../test/mockListingsApi')).listingsApiMock(importOriginal),
)
vi.mock('../api/matches', () => ({ getMatches: vi.fn(), dismissMatch: vi.fn(), undoDismissMatch: vi.fn() }))
vi.mock('../api/needs', () => ({ getMyNeeds: vi.fn() }))

const SQL = makeNeed({ id: '4a5b6c7d-8e9f-4a0b-9c1d-2e3f4a5b6c71', title: 'SQL joins help' })
const CALC = makeNeed({ id: '4a5b6c7d-8e9f-4a0b-9c1d-2e3f4a5b6c72', title: 'Calculator for the exam' })

beforeEach(() => {
  vi.mocked(loadListingMeta).mockReset().mockResolvedValue(META)
  vi.mocked(getMyNeeds)
    .mockReset()
    .mockResolvedValue({ items: [SQL, CALC], page: 1, limit: 20, total: 2, totalPages: 1 })
  vi.mocked(getMatches)
    .mockReset()
    .mockImplementation(async ({ needId } = {}) =>
      needId === SQL.id ? matchPage([makeMatch()], { total: 5, limit: 3 }) : matchPage([]),
    )
})

function renderPage() {
  return renderWithAuth(<SuggestionsPage />, {
    path: '/suggestions',
    session: SIGNED_IN,
    account: { status: 'ready', profile: SARA_WITH_NAME },
  })
}

describe('SuggestionsPage', () => {
  it('groups suggestions by my open needs, top 3 each, with a link to see the rest', async () => {
    renderPage()

    // Three loads in a row (labels, my needs, then each need's suggestions): allow more than
    // the default 1 s, so a busy test run doesn't fail it.
    const slow = { timeout: 4000 }
    expect(await screen.findByRole('heading', { level: 1, name: 'Suggestions' }, slow)).toBeInTheDocument()
    await waitFor(() => expect(getMyNeeds).toHaveBeenCalledWith({ status: 'open', page: 1 }))

    const sql = (await screen.findByRole('heading', { name: /SQL joins help/ }, slow)).closest('section')!
    expect(await within(sql).findByRole('link', { name: 'SQL help for beginners' }, slow)).toBeInTheDocument()
    expect(within(sql).getByRole('link', { name: /See all 5 for this need/ })).toHaveAttribute(
      'href',
      `/needs/${SQL.id}`,
    )
    expect(getMatches).toHaveBeenCalledWith({ needId: SQL.id, page: 1, limit: 3 })

    const calc = screen.getByRole('heading', { name: /Calculator for the exam/ }).closest('section')!
    expect(await within(calc).findByText(/No suggestions yet/, {}, slow)).toBeInTheDocument()
  })

  it('says nothing is ever sent (honesty)', async () => {
    renderPage()
    expect(await screen.findByText(/nothing is ever sent for you/)).toBeInTheDocument()
  })

  it('invites me to post a need when I have none open', async () => {
    vi.mocked(getMyNeeds).mockResolvedValue({ items: [], page: 1, limit: 20, total: 0, totalPages: 1 })
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Post a need to get suggestions' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Post a need/ })).toHaveAttribute('href', '/needs/new')
    expect(getMatches).not.toHaveBeenCalled()
  })
})
