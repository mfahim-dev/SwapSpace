import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { createListing, loadListingMeta } from '../../api/listings'
import type { MyProfile } from '../../api/me'
import { META, makeListing, SARA_WITH_NAME } from '../../test/listingFixtures'
import { renderWithAuth, SARA, SIGNED_IN } from '../../test/renderWithAuth'
import { CreateListingPage } from './CreateListingPage'

// vi.mock runs before imports, so the shared factory is loaded inside it.
vi.mock('../../api/listings', async (importOriginal) =>
  (await import('../../test/mockListingsApi')).listingsApiMock(importOriginal),
)
const createListingMock = vi.mocked(createListing)

beforeEach(() => {
  vi.mocked(loadListingMeta).mockReset().mockResolvedValue(META)
  createListingMock.mockReset()
})

function renderPage(profile: MyProfile = SARA_WITH_NAME) {
  return renderWithAuth(<CreateListingPage />, {
    path: '/listings/new',
    session: SIGNED_IN,
    account: { status: 'ready', profile },
  })
}

const publish = () => screen.getByRole('button', { name: 'Publish listing' })

async function fillSkill(user = userEvent.setup()) {
  await user.click(await screen.findByRole('radio', { name: /Skill or help/ }))
  // Long text is pasted, not typed key by key: each keystroke re-renders the form and its
  // live preview, which made these tests slow enough to time out on a busy machine.
  await user.click(screen.getByLabelText('Title'))
  await user.paste('SQL help for beginners')
  await user.click(screen.getByRole('combobox', { name: 'Category' }))
  await user.click(screen.getByRole('option', { name: /Databases/ }))
  await user.click(screen.getByLabelText('Description'))
  await user.paste('I can explain joins and GROUP BY with practice queries.')
  await user.click(screen.getByRole('checkbox', { name: /Free help/ }))
  return user
}

describe('CreateListingPage', () => {
  it('asks for a display name first instead of showing a form the API would refuse', () => {
    renderPage(SARA)

    expect(screen.getByRole('heading', { name: 'Add a display name and your campus first' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Set up profile/ })).toHaveAttribute('href', '/profile')
    expect(screen.queryByRole('button', { name: 'Publish listing' })).not.toBeInTheDocument()
  })

  it('asks for just the campus when the name is already set (campus is required)', () => {
    renderPage({ ...SARA, displayName: 'Sara K.', campus: null })

    expect(screen.getByRole('heading', { name: 'Add your campus first' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Publish listing' })).not.toBeInTheDocument()
  })

  it('builds the type choices from the API and shows exchange options only after a type is picked', async () => {
    const user = userEvent.setup()
    renderPage()

    const typeGroup = await screen.findByRole('group', { name: 'What are you offering?' })
    expect(within(typeGroup).getAllByRole('radio')).toHaveLength(3)
    expect(screen.queryByRole('group', { name: 'How would you like to exchange?' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('radio', { name: /Skill or help/ }))

    const modes = screen.getByRole('group', { name: 'How would you like to exchange?' })
    // Only the modes the API allows for skills:
    expect(
      within(modes)
        .getAllByRole('checkbox')
        .map((box) => (box as HTMLInputElement).value),
    ).toEqual(['skill_exchange', 'free_help'])
  })

  it('shows condition for physical items and the rights declaration for digital notes', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('radio', { name: /Physical item/ }))
    expect(screen.getByRole('group', { name: 'Condition' })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: /my own notes/ })).not.toBeInTheDocument()

    await user.click(screen.getByRole('radio', { name: /Digital notes/ }))
    expect(screen.queryByRole('group', { name: 'Condition' })).not.toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: /my own notes/ })).toBeInTheDocument()
  })

  it("helps place a physical item: each category shows what belongs there, and the chosen one's description stays visible", async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('radio', { name: /Physical item/ }))
    await user.click(screen.getByRole('combobox', { name: 'Category' }))
    expect(screen.getByRole('option', { name: /General & Other/ })).toHaveTextContent(
      'Calculators, stationery, lab coats',
    )

    await user.click(screen.getByRole('option', { name: /General & Other/ }))

    expect(screen.getByRole('combobox', { name: 'Category' })).toHaveAccessibleDescription(
      'Calculators, stationery, lab coats, anything else',
    )
  })

  it('drops modes that no longer fit when the type changes', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('radio', { name: /Physical item/ }))
    await user.click(screen.getByRole('checkbox', { name: /Lend/ }))
    await user.click(screen.getByRole('checkbox', { name: /Swap/ }))
    await user.click(screen.getByRole('radio', { name: /Digital notes/ }))

    // Swap is still allowed for digital notes; Lend is not offered any more.
    expect(screen.getByRole('checkbox', { name: /Swap/ })).toBeChecked()
    expect(screen.queryByRole('checkbox', { name: /Lend/ })).not.toBeInTheDocument()
  })

  it('points out missing fields without calling the API, and focuses the first one', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Publish listing' }))

    expect(screen.getByText("Choose what you're offering")).toBeInTheDocument()
    expect(screen.getByText('Add a title')).toBeInTheDocument()
    expect(screen.getByText('Choose a category', { selector: '.field__error span' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Physical item/ })).toHaveFocus()
    expect(createListingMock).not.toHaveBeenCalled()
  })

  it('publishes and opens the new listing', async () => {
    createListingMock.mockResolvedValue(makeListing({ id: 'new-listing-id' }))
    renderPage()
    const user = await fillSkill()

    await user.click(publish())

    expect(createListingMock).toHaveBeenCalledWith({
      type: 'skill',
      categoryId: META.categories[1]!.id,
      title: 'SQL help for beginners',
      description: 'I can explain joins and GROUP BY with practice queries.',
      exchangeModes: ['free_help'],
      condition: null,
      availability: [],
    })
    expect(await screen.findByTestId('location')).toHaveTextContent('/listings/new-listing-id')
  })

  it("shows the API's validation messages next to the right fields", async () => {
    createListingMock.mockRejectedValue(
      new ApiError(400, 'VALIDATION_ERROR', 'Some fields are invalid', {
        issues: [
          { field: 'description', message: 'Description must be at least 20 characters' },
          { field: 'exchangeModes.0', message: 'Unknown exchange mode' },
        ],
      }),
    )
    renderPage()
    const user = await fillSkill()

    await user.click(publish())

    expect(await screen.findByText('Description must be at least 20 characters')).toBeInTheDocument()
    expect(screen.getByText('Unknown exchange mode')).toBeInTheDocument()
    expect(screen.getByLabelText('Description')).toHaveFocus()
  })

  it('explains a network failure and keeps everything typed', async () => {
    createListingMock.mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', "Can't reach the SwapSpace server."))
    renderPage()
    const user = await fillSkill()

    await user.click(publish())

    expect(await screen.findByRole('alert')).toHaveTextContent("Can't reach the SwapSpace server.")
    expect(screen.getByLabelText('Title')).toHaveValue('SQL help for beginners')
  })

  it('links to the profile when the API says the profile is incomplete', async () => {
    createListingMock.mockRejectedValue(
      new ApiError(409, 'PROFILE_INCOMPLETE', 'Add a display name to your profile before posting a listing'),
    )
    renderPage()
    const user = await fillSkill()

    await user.click(publish())

    expect(await screen.findByRole('link', { name: 'Go to your profile' })).toHaveAttribute('href', '/profile')
  })

  it('shows a retry when categories and options fail to load', async () => {
    vi.mocked(loadListingMeta).mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', 'Offline'))
    renderPage()

    expect(await screen.findByRole('heading', { name: "We couldn't load this page" })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Try again/ })).toBeInTheDocument()
  })
})
