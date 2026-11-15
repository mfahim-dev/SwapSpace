import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { archiveListing, getListing, loadListingMeta, type Listing } from '../../api/listings'
import { META, makeListing, SARA_WITH_NAME } from '../../test/listingFixtures'
import { renderWithAuth, SIGNED_IN } from '../../test/renderWithAuth'
import { ListingDetailPage } from './ListingDetailPage'

vi.mock('../../api/listings', async (importOriginal) =>
  (await import('../../test/mockListingsApi')).listingsApiMock(importOriginal),
)
// The Report dialog has its own tests; here it only has to appear or not.
vi.mock('../../api/reports', () => ({ createReport: vi.fn(), loadReportOptions: vi.fn(() => new Promise(() => {})) }))
const getListingMock = vi.mocked(getListing)
const archiveListingMock = vi.mocked(archiveListing)

beforeEach(() => {
  vi.mocked(loadListingMeta).mockReset().mockResolvedValue(META)
  getListingMock.mockReset()
  archiveListingMock.mockReset()
})

function renderDetail(listing: Listing | Error) {
  if (listing instanceof Error) getListingMock.mockRejectedValue(listing)
  else getListingMock.mockResolvedValue(listing)
  return renderWithAuth(<ListingDetailPage />, {
    path: '/listings/:id',
    route: '/listings/3f9a1c7e-5b2d-4e8f-9a6c-0d1e2f3a4b5c',
    session: SIGNED_IN,
    account: { status: 'ready', profile: SARA_WITH_NAME },
  })
}

describe('ListingDetailPage', () => {
  it('shows the listing with labels from the API', async () => {
    renderDetail(makeListing())

    expect(await screen.findByRole('heading', { level: 1, name: 'SQL help for beginners' })).toBeInTheDocument()
    expect(getListingMock).toHaveBeenCalledWith('3f9a1c7e-5b2d-4e8f-9a6c-0d1e2f3a4b5c')
    expect(screen.getByText('Free help')).toBeInTheDocument() // label, not "free_help"
    expect(screen.getByText('Saturday')).toBeInTheDocument() // the one day with a ticked time
    expect(screen.getByText('Sara K.')).toBeInTheDocument()
  })

  it('shows Edit and Archive only when the API says the viewer may use them', async () => {
    renderDetail(makeListing())

    expect(await screen.findByRole('link', { name: /Edit listing/ })).toHaveAttribute(
      'href',
      '/listings/3f9a1c7e-5b2d-4e8f-9a6c-0d1e2f3a4b5c/edit',
    )
    expect(screen.getByRole('button', { name: /Archive/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Report listing' })).not.toBeInTheDocument() // your own
  })

  it("hides owner actions on someone else's listing", async () => {
    renderDetail(
      makeListing({
        owner: { id: 'other', displayName: 'Bilal' },
        viewerCan: { edit: false, archive: false, report: true },
      }),
    )

    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByRole('link', { name: /Edit listing/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Archive/ })).not.toBeInTheDocument()
    // The request action loads my sent exchanges; without a match it offers "Request exchange".
    expect(await screen.findByRole('link', { name: /Request exchange/ })).toHaveAttribute(
      'href',
      '/listings/3f9a1c7e-5b2d-4e8f-9a6c-0d1e2f3a4b5c/request',
    )
    expect(screen.getByRole('button', { name: 'Report listing' })).toBeInTheDocument() // viewerCan.report
  })

  it('asks for confirmation before archiving, and Cancel changes nothing', async () => {
    const user = userEvent.setup()
    renderDetail(makeListing())

    await user.click(await screen.findByRole('button', { name: /Archive/ }))
    const dialog = screen.getByRole('dialog', { name: 'Archive this listing?' })
    expect(dialog).toHaveTextContent('SQL help for beginners')
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus() // the safe choice

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(archiveListingMock).not.toHaveBeenCalled()
  })

  it('archives after confirming, then shows the archived state without owner actions', async () => {
    const user = userEvent.setup()
    archiveListingMock.mockResolvedValue(
      makeListing({
        status: 'archived',
        archivedAt: '2026-11-09T09:00:00.000Z',
        viewerCan: { edit: false, archive: false, report: false },
      }),
    )
    renderDetail(makeListing())

    await user.click(await screen.findByRole('button', { name: /Archive/ }))
    await user.click(screen.getByRole('button', { name: 'Archive listing' }))

    expect(archiveListingMock).toHaveBeenCalledWith('3f9a1c7e-5b2d-4e8f-9a6c-0d1e2f3a4b5c')
    expect(await screen.findByText('Listing archived')).toBeInTheDocument()
    expect(screen.getByText('This listing is archived')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Edit listing/ })).not.toBeInTheDocument()
  })

  it('explains a failed archive (e.g. archived in another tab)', async () => {
    const user = userEvent.setup()
    archiveListingMock.mockRejectedValue(
      new ApiError(409, 'LISTING_ARCHIVED', "This listing is archived and can't be changed"),
    )
    renderDetail(makeListing())

    await user.click(await screen.findByRole('button', { name: /Archive/ }))
    await user.click(screen.getByRole('button', { name: 'Archive listing' }))

    expect(await screen.findByRole('alert')).toHaveTextContent("This listing is archived and can't be changed")
  })

  it('shows "not found" for a 404', async () => {
    renderDetail(new ApiError(404, 'NOT_FOUND', 'Listing not found'))

    expect(await screen.findByRole('heading', { name: 'Listing not found' })).toBeInTheDocument()
  })

  it('offers "Back to results" (with the filters) when opened from browse', async () => {
    getListingMock.mockResolvedValue(makeListing({ viewerCan: { edit: false, archive: false, report: true } }))
    renderWithAuth(<ListingDetailPage />, {
      path: '/listings/:id',
      route: {
        pathname: '/listings/3f9a1c7e-5b2d-4e8f-9a6c-0d1e2f3a4b5c',
        state: { from: '/listings?q=sql&type=skill' },
      },
      session: SIGNED_IN,
      account: { status: 'ready', profile: SARA_WITH_NAME },
    })

    expect(await screen.findByRole('link', { name: 'Back to results' })).toHaveAttribute(
      'href',
      '/listings?q=sql&type=skill',
    )
  })

  it('offers a retry for other errors', async () => {
    renderDetail(new ApiError(0, 'NETWORK_ERROR', "Can't reach the SwapSpace server."))

    expect(await screen.findByRole('heading', { name: "We couldn't load this listing" })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Try again/ })).toBeInTheDocument()
  })

  it("tells the owner a moderator hid it, with the rule's label", async () => {
    renderDetail(
      makeListing({
        status: 'archived',
        archivedAt: '2026-11-09T09:00:00.000Z',
        viewerCan: { edit: false, archive: false, report: false },
        moderation: { hiddenReasonLabel: 'Asking for money', hiddenAt: '2026-11-09T09:00:00.000Z' },
      }),
    )

    expect(await screen.findByText('Hidden by a moderator: Asking for money')).toBeInTheDocument()
    expect(screen.queryByText('This listing is archived')).not.toBeInTheDocument()
  })

  it('lets the owner ask for a review when the API allows it', async () => {
    renderDetail(
      makeListing({
        status: 'archived',
        archivedAt: '2026-11-09T09:00:00.000Z',
        viewerCan: { edit: false, archive: false, report: false, appeal: true },
        moderation: {
          actionId: 'hide-1',
          hiddenReasonLabel: 'Asking for money',
          hiddenAt: '2026-11-09T09:00:00.000Z',
          appealableUntil: '2026-11-23T09:00:00.000Z',
          appeal: null,
        },
      }),
    )
    expect(await screen.findByRole('button', { name: 'Ask for a review' })).toBeInTheDocument()
  })
})
