import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getListing, loadListingMeta, updateListing, type Listing } from '../../api/listings'
import { META, makeListing, SARA_WITH_NAME } from '../../test/listingFixtures'
import { renderWithAuth, SIGNED_IN } from '../../test/renderWithAuth'
import { EditListingPage } from './EditListingPage'

vi.mock('../../api/listings', async (importOriginal) =>
  (await import('../../test/mockListingsApi')).listingsApiMock(importOriginal),
)
const updateListingMock = vi.mocked(updateListing)

beforeEach(() => {
  vi.mocked(loadListingMeta).mockReset().mockResolvedValue(META)
  vi.mocked(getListing).mockReset()
  updateListingMock.mockReset()
})

function renderEdit(listing: Listing) {
  vi.mocked(getListing).mockResolvedValue(listing)
  return renderWithAuth(<EditListingPage />, {
    path: '/listings/:id/edit',
    route: `/listings/${listing.id}/edit`,
    session: SIGNED_IN,
    account: { status: 'ready', profile: SARA_WITH_NAME },
  })
}

describe('EditListingPage', () => {
  it('fills the form with the current listing and locks the type', async () => {
    renderEdit(makeListing())

    expect(await screen.findByLabelText('Title')).toHaveValue('SQL help for beginners')
    expect(screen.getByRole('combobox', { name: 'Category' })).toHaveTextContent('Databases')
    expect(screen.getByRole('checkbox', { name: /Free help/ })).toBeChecked()
    expect(screen.queryByRole('radio', { name: /Physical item/ })).not.toBeInTheDocument()
    expect(screen.getByText(/Can't be changed/)).toBeInTheDocument()
  })

  it('keeps Save disabled until something changes', async () => {
    const user = userEvent.setup()
    renderEdit(makeListing())

    const save = await screen.findByRole('button', { name: 'Save changes' })
    expect(save).toBeDisabled()
    await user.type(screen.getByLabelText('Title'), '!')
    expect(save).toBeEnabled()
  })

  it('sends only the changed fields, then returns to the listing', async () => {
    const user = userEvent.setup()
    const listing = makeListing()
    updateListingMock.mockResolvedValue(listing)
    renderEdit(listing)

    const title = await screen.findByLabelText('Title')
    await user.clear(title)
    await user.paste('SQL and joins help')
    await user.click(screen.getByRole('checkbox', { name: /Weekdays, evening/ }))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(updateListingMock).toHaveBeenCalledWith(listing.id, {
      title: 'SQL and joins help',
      // Weekdays + evening = Monday to Friday evening; the earlier single time is kept, in the API's order.
      availability: ['mon_evening', 'tue_evening', 'wed_evening', 'thu_evening', 'fri_evening', 'sat_morning'],
    })
    expect(await screen.findByTestId('location')).toHaveTextContent(`/listings/${listing.id}`)
  })

  it("explains why an archived listing can't be edited", async () => {
    renderEdit(makeListing({ status: 'archived', viewerCan: { edit: false, archive: false, report: false } }))

    expect(await screen.findByRole('heading', { name: "You can't edit this listing" })).toBeInTheDocument()
    expect(screen.getByText('Archived listings can no longer be changed.')).toBeInTheDocument()
  })

  it("explains why someone else's listing can't be edited", async () => {
    renderEdit(makeListing({ viewerCan: { edit: false, archive: false, report: true } }))

    expect(await screen.findByText('Only the student who posted it can edit it.')).toBeInTheDocument()
  })
})
