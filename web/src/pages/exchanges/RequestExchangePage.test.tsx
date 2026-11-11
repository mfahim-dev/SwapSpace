import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { createExchange, loadExchangeOptions } from '../../api/exchanges'
import { getListing, getMyListings, loadListingMeta } from '../../api/listings'
import { EXCHANGE_OPTIONS, makeExchange } from '../../test/exchangeFixtures'
import { DHAMTOUR, makeListing, META } from '../../test/listingFixtures'
import type { AccountState } from '../../auth/AuthContext'
import { renderWithAuth, SARA, SIGNED_IN } from '../../test/renderWithAuth'
import { RequestExchangePage } from './RequestExchangePage'

vi.mock('../../api/exchanges', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/exchanges')>()),
  createExchange: vi.fn(),
  loadExchangeOptions: vi.fn(),
}))
vi.mock('../../api/listings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/listings')>()),
  loadListingMeta: vi.fn(),
  getListing: vi.fn(),
  getMyListings: vi.fn(),
}))

const SARA_READY = { status: 'ready' as const, profile: { ...SARA, displayName: 'Sara Khan', campus: DHAMTOUR } }

beforeEach(() => {
  vi.mocked(loadListingMeta).mockReset().mockResolvedValue(META)
  vi.mocked(loadExchangeOptions).mockReset().mockResolvedValue(EXCHANGE_OPTIONS)
  vi.mocked(getMyListings).mockReset().mockResolvedValue({ items: [], page: 1, limit: 20, total: 0, totalPages: 0 })
  vi.mocked(getListing).mockReset()
  vi.mocked(createExchange).mockReset()
})

// A calculator offered by someone else, lendable or swappable.
function otherListing() {
  return makeListing({
    id: 'list-1',
    type: 'physical_resource',
    title: 'Casio fx-991ES calculator',
    exchangeModes: ['lend', 'give_away'],
    owner: { id: 'ali-1', displayName: 'Ali Raza' },
    viewerCan: { edit: false, archive: false, report: true },
  })
}

function renderRequest(listing = otherListing(), account: AccountState = SARA_READY) {
  vi.mocked(getListing).mockResolvedValue(listing)
  return renderWithAuth(<RequestExchangePage />, {
    path: '/listings/:id/request',
    route: '/listings/list-1/request',
    session: SIGNED_IN,
    account,
  })
}

describe('RequestExchangePage', () => {
  it('without a display name: points at the notice instead of sending (DESIGN.md §7.4)', async () => {
    const user = userEvent.setup()
    renderRequest(otherListing(), { status: 'ready', profile: { ...SARA, displayName: null, campus: DHAMTOUR } })

    await user.click(await screen.findByRole('radio', { name: /Give away/ }))
    await user.type(screen.getByLabelText(/Note to Ali Raza/), 'I need this for my exam next week, thank you!')
    await user.click(screen.getByRole('button', { name: /Send request/ }))

    expect(vi.mocked(createExchange)).not.toHaveBeenCalled()
    expect(screen.getByText('Add a display name first').closest('.alert-focus')).toHaveFocus() // campus is set here
    expect(screen.getByRole('link', { name: 'Set up your profile' })).toHaveAttribute('href', '/profile')
  })

  it('links to the help page and shows a first-time hint that can be closed for good', async () => {
    const user = userEvent.setup()
    localStorage.clear()
    const { unmount } = renderRequest()

    expect(await screen.findByRole('link', { name: 'How an exchange works' })).toHaveAttribute('href', '/help')
    const hint = screen.getByRole('complementary', { name: 'Your first request?' })
    await user.click(within(hint).getByRole('button', { name: 'Got it' }))
    expect(screen.queryByRole('complementary', { name: 'Your first request?' })).not.toBeInTheDocument()

    unmount()
    renderRequest()
    await screen.findByRole('heading', { level: 1, name: /Request this/ })
    expect(screen.queryByRole('complementary', { name: 'Your first request?' })).not.toBeInTheDocument()
  })

  it('offers only the ways this listing can be exchanged', async () => {
    renderRequest()
    expect(await screen.findByRole('heading', { level: 1, name: /Request this/ })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Lend/ })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Give away/ })).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: /Swap/ })).not.toBeInTheDocument()
  })

  it('sends the request and goes to its page', async () => {
    const user = userEvent.setup()
    renderRequest()
    vi.mocked(createExchange).mockResolvedValue(makeExchange({ id: 'new-exch' }))

    await user.click(await screen.findByRole('radio', { name: /Give away/ }))
    await user.type(
      screen.getByLabelText(/Note to Ali Raza/),
      'I really need this for my exam next week, thank you so much!',
    )
    await user.click(screen.getByRole('button', { name: /Send request/ }))

    expect(vi.mocked(createExchange)).toHaveBeenCalledWith(
      expect.objectContaining({ listingId: 'list-1', mode: 'give_away' }),
    )
    expect(await screen.findByTestId('location')).toHaveTextContent('/exchanges/new-exch')
  })

  it('shows a per-field error when the note is too short', async () => {
    const user = userEvent.setup()
    renderRequest()

    await user.click(await screen.findByRole('radio', { name: /Give away/ }))
    await user.type(screen.getByLabelText(/Note to Ali Raza/), 'too short')
    await user.click(screen.getByRole('button', { name: /Send request/ }))

    expect(vi.mocked(createExchange)).not.toHaveBeenCalled()
    expect(screen.getByText(/at least 10 characters/)).toBeInTheDocument()
  })

  it('turns an already-open request into a link to it', async () => {
    const user = userEvent.setup()
    renderRequest()
    vi.mocked(createExchange).mockRejectedValue(
      new ApiError(409, 'REQUEST_ALREADY_OPEN', 'You already have an open request for this listing', {
        exchangeRequestId: 'existing-1',
      }),
    )

    await user.click(await screen.findByRole('radio', { name: /Give away/ }))
    await user.type(screen.getByLabelText(/Note to Ali Raza/), 'This note is definitely long enough to pass.')
    await user.click(screen.getByRole('button', { name: /Send request/ }))

    expect(await screen.findByRole('link', { name: 'Open it' })).toHaveAttribute('href', '/exchanges/existing-1')
  })

  it("won't let you request your own listing", async () => {
    renderRequest(
      makeListing({
        id: 'list-1',
        owner: { id: SARA.id, displayName: 'Sara Khan' },
        viewerCan: { edit: true, archive: true, report: false },
      }),
    )

    expect(await screen.findByText('This is your own listing')).toBeInTheDocument()
  })
})
