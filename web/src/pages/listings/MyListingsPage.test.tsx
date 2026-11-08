import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { getMyListings, loadListingMeta, type Listing, type Page } from '../../api/listings'
import { META, makeListing, SARA_WITH_NAME } from '../../test/listingFixtures'
import { renderWithAuth, SIGNED_IN } from '../../test/renderWithAuth'
import { MyListingsPage } from './MyListingsPage'

vi.mock('../../api/listings', async (importOriginal) =>
  (await import('../../test/mockListingsApi')).listingsApiMock(importOriginal),
)
const getMyListingsMock = vi.mocked(getMyListings)

function page(items: Listing[], overrides: Partial<Page<Listing>> = {}): Page<Listing> {
  return { items, page: 1, limit: 20, total: items.length, totalPages: 1, ...overrides }
}

beforeEach(() => {
  vi.mocked(loadListingMeta).mockReset().mockResolvedValue(META)
  getMyListingsMock.mockReset()
})

function renderMine(route = '/me/listings') {
  return renderWithAuth(<MyListingsPage />, {
    path: '/me/listings',
    route,
    session: SIGNED_IN,
    account: { status: 'ready', profile: SARA_WITH_NAME },
  })
}

describe('MyListingsPage', () => {
  it('shows active listings by default, each linking to its page', async () => {
    getMyListingsMock.mockResolvedValue(page([makeListing()]))
    renderMine()

    expect(await screen.findByRole('link', { name: 'SQL help for beginners' })).toHaveAttribute(
      'href',
      '/listings/3f9a1c7e-5b2d-4e8f-9a6c-0d1e2f3a4b5c',
    )
    expect(getMyListingsMock).toHaveBeenCalledWith({ status: 'active', page: 1 })
    expect(screen.getByRole('link', { name: 'Active' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByText('1 active listing')).toBeInTheDocument()
  })

  it('reads the tab and page from the URL', async () => {
    getMyListingsMock.mockResolvedValue(page([], { page: 2, total: 25, totalPages: 2 }))
    renderMine('/me/listings?status=archived&page=2')

    await screen.findByText('Nothing on this page')
    expect(getMyListingsMock).toHaveBeenCalledWith({ status: 'archived', page: 2 })
    expect(screen.getByRole('link', { name: 'Archived' })).toHaveAttribute('aria-current', 'page')
  })

  it('invites a first listing when there are none', async () => {
    getMyListingsMock.mockResolvedValue(page([]))
    renderMine()

    expect(await screen.findByRole('heading', { name: "You haven't posted anything yet" })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Post your first listing/ })).toHaveAttribute('href', '/listings/new')
  })

  it('has its own empty message for the archived tab', async () => {
    getMyListingsMock.mockResolvedValue(page([]))
    renderMine('/me/listings?status=archived')

    expect(await screen.findByRole('heading', { name: 'No archived listings' })).toBeInTheDocument()
  })

  it('shows Previous/Next with the page in the URL when there are more pages', async () => {
    getMyListingsMock.mockResolvedValue(page([makeListing()], { total: 41, totalPages: 3 }))
    renderMine()

    expect(await screen.findByText('Page 1 of 3')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Next/ })).toHaveAttribute('href', '/me/listings?page=2')
    expect(screen.queryByRole('link', { name: /Previous/ })).not.toBeInTheDocument()
  })

  it('offers a retry when loading fails, and retries', async () => {
    const user = userEvent.setup()
    getMyListingsMock
      .mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', "Can't reach the SwapSpace server."))
      .mockResolvedValue(page([makeListing()]))
    renderMine()

    await user.click(await screen.findByRole('button', { name: /Try again/ }))

    expect(await screen.findByRole('link', { name: 'SQL help for beginners' })).toBeInTheDocument()
    expect(getMyListingsMock).toHaveBeenCalledTimes(2)
  })
})
