import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { listExchanges, loadExchangeOptions } from '../../api/exchanges'
import { loadListingMeta } from '../../api/listings'
import { can, EXCHANGE_OPTIONS, makeExchange } from '../../test/exchangeFixtures'
import { META } from '../../test/listingFixtures'
import { renderWithAuth, SIGNED_IN } from '../../test/renderWithAuth'
import { ExchangesPage } from './ExchangesPage'

vi.mock('../../api/exchanges', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/exchanges')>()),
  listExchanges: vi.fn(),
  loadExchangeOptions: vi.fn(),
}))
vi.mock('../../api/listings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/listings')>()),
  loadListingMeta: vi.fn(),
}))

beforeEach(() => {
  vi.mocked(loadListingMeta).mockReset().mockResolvedValue(META)
  vi.mocked(loadExchangeOptions).mockReset().mockResolvedValue(EXCHANGE_OPTIONS)
  vi.mocked(listExchanges).mockReset()
})

const page = (items: ReturnType<typeof makeExchange>[]) => ({
  items,
  page: 1,
  limit: 20,
  total: items.length,
  totalPages: 1,
})

describe('ExchangesPage', () => {
  it('lists open exchanges and flags the one that needs me', async () => {
    vi.mocked(listExchanges).mockResolvedValue(
      page([
        makeExchange({
          id: 'x1',
          status: 'accepted',
          viewerRole: 'owner',
          nextStep: { who: 'you', code: 'confirm_meeting', label: 'Confirm the suggested meeting' },
          viewerCan: can({ confirmMeeting: true }),
        }),
        makeExchange({
          id: 'x2',
          listing: { id: 'list-2', title: 'OS notes', type: 'digital_resource', status: 'active' },
        }),
      ]),
    )

    renderWithAuth(<ExchangesPage />, {
      path: '/exchanges',
      session: SIGNED_IN,
      account: { status: 'ready', profile: undefined } as never,
    })

    expect(await screen.findByText('2 open exchanges')).toBeInTheDocument()
    expect(screen.getByText('Your move:')).toBeInTheDocument()
    expect(screen.getByText('Confirm the suggested meeting')).toBeInTheDocument()
    // Status badges are soft tints, never the solid blue of primary buttons.
    expect(screen.getAllByText('Accepted')[0]!.closest('.badge')).toHaveClass('badge--info')
    // Each row links to its exchange.
    expect(screen.getByRole('link', { name: 'Casio fx-991ES calculator' })).toHaveAttribute('href', '/exchanges/x1')
  })

  it('asks for the right list from the API based on the URL', async () => {
    vi.mocked(listExchanges).mockResolvedValue(page([]))
    renderWithAuth(<ExchangesPage />, {
      path: '/exchanges',
      route: '/exchanges?view=past&role=sent',
      session: SIGNED_IN,
      account: { status: 'ready', profile: undefined } as never,
    })

    await screen.findByText('Nothing here yet')
    expect(vi.mocked(listExchanges)).toHaveBeenCalledWith(
      expect.objectContaining({ role: 'sent', status: ['completed', 'rejected', 'cancelled'] }),
    )
  })

  it('uses the pill switch for Open | Past and filter chips for All / Received / Sent', async () => {
    vi.mocked(listExchanges).mockResolvedValue(page([]))
    renderWithAuth(<ExchangesPage />, {
      path: '/exchanges',
      route: '/exchanges?view=past&role=sent',
      session: SIGNED_IN,
      account: { status: 'ready', profile: undefined } as never,
    })
    await screen.findByText('Nothing here yet')
    const chips = screen.getByRole('navigation', { name: 'Sent or received' })
    expect(within(chips).getByRole('link', { name: 'Sent' })).toHaveAttribute('aria-current', 'page')
    expect(within(chips).getByRole('link', { name: 'Sent' })).toHaveClass('filter-chip')
    expect(within(chips).getByRole('link', { name: 'All' })).toHaveAttribute('href', '/exchanges?view=past')
    expect(screen.getByRole('link', { name: 'Past' })).toHaveAttribute('aria-current', 'page')
  })

  it('shows an empty state for open exchanges', async () => {
    vi.mocked(listExchanges).mockResolvedValue(page([]))
    renderWithAuth(<ExchangesPage />, {
      path: '/exchanges',
      session: SIGNED_IN,
      account: { status: 'ready', profile: undefined } as never,
    })

    const empty = await screen.findByText('No open exchanges')
    expect(empty).toBeInTheDocument()
    expect(
      within(empty.closest('.empty-state') as HTMLElement).getByRole('link', { name: 'Browse listings' }),
    ).toBeInTheDocument()
  })
})
