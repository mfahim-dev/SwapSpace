import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { getListings, loadListingMeta, type Listing, type Page } from '../../api/listings'
import { META, makeListing, SARA_WITH_NAME } from '../../test/listingFixtures'
import { renderWithAuth, SIGNED_IN } from '../../test/renderWithAuth'
import { BrowsePage } from './BrowsePage'

vi.mock('../../api/listings', async (importOriginal) => ({
  ...(await (await import('../../test/mockListingsApi')).listingsApiMock(importOriginal)),
  getListings: vi.fn(),
}))
const getListingsMock = vi.mocked(getListings)

function page(items: Listing[], overrides: Partial<Page<Listing>> = {}): Page<Listing> {
  return { items, page: 1, limit: 20, total: items.length, totalPages: 1, ...overrides }
}

const BILAL_LISTING = makeListing({
  id: 'b1',
  title: 'Casio calculator',
  type: 'physical_resource',
  condition: 'good',
  exchangeModes: ['lend'],
  owner: { id: 'bilal', displayName: 'Bilal A.' },
  viewerCan: { edit: false, archive: false, report: true },
})

beforeEach(() => {
  vi.mocked(loadListingMeta).mockReset().mockResolvedValue(META)
  getListingsMock.mockReset().mockResolvedValue(page([BILAL_LISTING]))
})

function renderBrowse(route = '/listings') {
  return renderWithAuth(<BrowsePage />, {
    path: '/listings',
    route,
    session: SIGNED_IN,
    account: { status: 'ready', profile: SARA_WITH_NAME },
  })
}

const lastFilters = () => getListingsMock.mock.lastCall![0]
const location = () => screen.getByTestId('location').textContent

describe('BrowsePage', () => {
  it('shows listings with their owner, and the count', async () => {
    renderBrowse()

    expect(await screen.findByRole('link', { name: 'Casio calculator' })).toHaveAttribute('href', '/listings/b1')
    expect(screen.getByText('Bilal A.')).toBeInTheDocument()
    expect(screen.getByText('1 listing')).toBeInTheDocument()
    expect(lastFilters()).toEqual({
      q: undefined,
      category: undefined,
      type: [],
      mode: [],
      availability: [],
      sort: 'newest',
      page: 1,
    })
  })

  it('loads the filters from the URL (so links and refresh work)', async () => {
    renderBrowse('/listings?q=calc&type=physical_resource&mode=lend&page=2')

    await screen.findByRole('link', { name: 'Casio calculator' })
    expect(lastFilters()).toMatchObject({ q: 'calc', type: ['physical_resource'], mode: ['lend'], page: 2 })
    expect(screen.getByRole('searchbox', { name: 'Search listings' })).toHaveValue('calc')
    expect(screen.getByRole('checkbox', { name: /Physical item/ })).toBeChecked()
  })

  it('searches on submit and starts again at page 1', async () => {
    const user = userEvent.setup()
    renderBrowse('/listings?page=3')

    await user.type(await screen.findByRole('searchbox', { name: 'Search listings' }), 'sql joins')
    await user.click(screen.getByRole('button', { name: 'Search' }))

    expect(location()).toBe('/listings?q=sql+joins')
    expect(lastFilters()).toMatchObject({ q: 'sql joins', page: 1 })
  })

  it('applies a chip filter straight away', async () => {
    const user = userEvent.setup()
    renderBrowse()

    await user.click(await screen.findByRole('checkbox', { name: /Skill or help/ }))

    expect(location()).toBe('/listings?type=skill')
    expect(lastFilters()).toMatchObject({ type: ['skill'] })
  })

  it('only offers exchange modes that fit the chosen type, and drops ones that no longer fit', async () => {
    const user = userEvent.setup()
    renderBrowse('/listings?mode=lend')

    const exchange = await screen.findByRole('group', { name: 'Exchange' })
    expect(within(exchange).getAllByRole('checkbox')).toHaveLength(5) // no type chosen: all modes

    await user.click(screen.getByRole('checkbox', { name: /Skill or help/ }))

    expect(
      within(screen.getByRole('group', { name: 'Exchange' }))
        .getAllByRole('checkbox')
        .map((c) => (c as HTMLInputElement).value),
    ).toEqual(['skill_exchange', 'free_help'])
    expect(location()).toBe('/listings?type=skill') // "lend" was dropped
  })

  it('filters by category with our dropdown (by slug in the URL)', async () => {
    const user = userEvent.setup()
    renderBrowse()

    await user.click(await screen.findByRole('combobox', { name: 'Category' }))
    await user.click(screen.getByRole('option', { name: /General & Other/ }))

    expect(location()).toBe('/listings?category=general')
  })

  it('filters by availability with the time chips', async () => {
    const user = userEvent.setup()
    renderBrowse()

    await user.click(await screen.findByText('Free at certain times'))
    await user.click(screen.getByRole('checkbox', { name: /Weekends, morning/ }))

    expect(location()).toBe('/listings?availability=sat_morning%2Csun_morning')
  })

  it('keeps every filter in the page links', async () => {
    getListingsMock.mockResolvedValue(page([BILAL_LISTING], { total: 45, totalPages: 3 }))
    renderBrowse('/listings?q=calc&mode=lend')

    expect(await screen.findByRole('link', { name: /Next/ })).toHaveAttribute(
      'href',
      '/listings?q=calc&mode=lend&page=2',
    )
  })

  it('clears search and filters in one go', async () => {
    const user = userEvent.setup()
    renderBrowse('/listings?q=calc&type=physical_resource')

    await user.click((await screen.findAllByRole('button', { name: 'Clear search and filters' }))[0]!)

    expect(location()).toBe('/listings')
    expect(screen.getByRole('searchbox', { name: 'Search listings' })).toHaveValue('')
  })

  it('says "No listings match" (with a way out) when filters find nothing', async () => {
    getListingsMock.mockResolvedValue(page([]))
    renderBrowse('/listings?q=astrology')

    expect(await screen.findByRole('heading', { name: 'No listings match' })).toBeInTheDocument()
  })

  it('invites the first listing when nothing has been posted at all', async () => {
    getListingsMock.mockResolvedValue(page([]))
    renderBrowse()

    expect(await screen.findByRole('heading', { name: 'Nothing posted yet' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Post the first listing/ })).toHaveAttribute('href', '/listings/new')
  })

  it('explains an old link with an invalid filter instead of offering a useless retry', async () => {
    getListingsMock.mockRejectedValue(
      new ApiError(400, 'VALIDATION_ERROR', 'Some fields are invalid', {
        issues: [{ field: 'category', message: 'Unknown category' }],
      }),
    )
    renderBrowse('/listings?category=astrology')

    expect(
      await screen.findByRole('heading', { name: "Some filters in this link aren't valid any more" }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Try again/ })).not.toBeInTheDocument()
  })

  it('offers a retry for network errors', async () => {
    getListingsMock.mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', "Can't reach the SwapSpace server."))
    renderBrowse()

    expect(await screen.findByRole('button', { name: /Try again/ })).toBeInTheDocument()
  })

  it('has a Filters button for small screens that reports whether the panel is open', async () => {
    const user = userEvent.setup()
    renderBrowse('/listings?type=skill')

    const toggle = await screen.findByRole('button', { name: /Filters/ })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveTextContent('1') // one filter active

    await user.click(toggle)
    expect(screen.getByRole('button', { name: /Hide filters/ })).toHaveAttribute('aria-expanded', 'true')
  })
})
