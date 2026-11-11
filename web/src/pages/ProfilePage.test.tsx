import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { getCampuses } from '../api/campuses'
import { updateMe, type MyProfile } from '../api/me'
import { renderWithAuth, SARA, SIGNED_IN } from '../test/renderWithAuth'
import { ProfilePage } from './ProfilePage'

// Only the network call is faked; validationIssues() stays real.
vi.mock('../api/me', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/me')>()),
  updateMe: vi.fn(),
}))
const updateMeMock = vi.mocked(updateMe)
vi.mock('../api/campuses', () => ({ getCampuses: vi.fn() }))
const DHAMTOUR = { id: '3e1f6a2b-7c4d-4e8f-9a0b-1c2d3e4f5a6b', slug: 'dhamtour', name: 'Dhamtour', description: null }
const MAIN = { id: '3e1f6a2b-7c4d-4e8f-9a0b-1c2d3e4f5a6c', slug: 'main', name: 'Main campus', description: null }

// Braces matter: if beforeEach RETURNS a function, Vitest runs it as cleanup after the
// test. `() => updateMeMock.mockReset()` returns the mock, so Vitest would call updateMe()
// once more after every test (that's how this bug was found).
beforeEach(() => {
  updateMeMock.mockReset()
  vi.mocked(getCampuses)
    .mockReset()
    .mockResolvedValue({ items: [DHAMTOUR, MAIN] })
})

function renderProfile(profile: MyProfile = SARA) {
  return renderWithAuth(<ProfilePage />, {
    path: '/profile',
    session: SIGNED_IN,
    account: { status: 'ready', profile },
  })
}

const nameInput = () => screen.getByLabelText('Display name')
const bioInput = () => screen.getByLabelText('Bio (optional)')
const saveButton = () => screen.getByRole('button', { name: 'Save changes' })

describe('ProfilePage', () => {
  it('shows the current profile and private account details', () => {
    renderProfile({ ...SARA, displayName: 'Sara K.', bio: 'CS student' })

    expect(nameInput()).toHaveValue('Sara K.')
    expect(bioInput()).toHaveValue('CS student')
    expect(screen.getByText(SARA.email)).toBeInTheDocument()
    expect(screen.getByText('Only you can see this')).toBeInTheDocument()
    expect(screen.getByText('Member')).toBeInTheDocument()
    expect(screen.getByText('Active')).toBeInTheDocument()
  })

  it('keeps Save disabled until something changes', async () => {
    renderProfile()
    expect(saveButton()).toBeDisabled()

    await userEvent.type(nameInput(), 'Sara')
    expect(saveButton()).toBeEnabled()
    expect(screen.getByText('You have unsaved changes.')).toBeInTheDocument()
  })

  it('sends only the changed fields and shows a confirmation', async () => {
    const saved = { ...SARA, displayName: 'Sara K.' }
    updateMeMock.mockResolvedValue(saved)
    const { auth } = renderProfile()

    await userEvent.type(nameInput(), 'Sara K.')
    await userEvent.click(saveButton())

    expect(updateMeMock).toHaveBeenCalledWith({ displayName: 'Sara K.' })
    expect(await screen.findByRole('status')).toHaveTextContent('Profile saved')
    expect(auth.setProfile).toHaveBeenCalledWith(saved) // header + dashboard update too
    expect(saveButton()).toBeDisabled()
  })

  it('shows the cleaned-up value the API saved', async () => {
    updateMeMock.mockResolvedValue({ ...SARA, displayName: 'Sara K.' })
    renderProfile()

    await userEvent.type(nameInput(), '  Sara    K. ')
    await userEvent.click(saveButton())

    expect(await screen.findByDisplayValue('Sara K.')).toBeInTheDocument()
  })

  it("puts the API's validation message next to the right field and focuses it", async () => {
    updateMeMock.mockRejectedValue(
      new ApiError(400, 'VALIDATION_ERROR', 'Some fields are invalid', {
        issues: [{ field: 'displayName', message: 'Display name must be at least 2 characters' }],
      }),
    )
    renderProfile()

    await userEvent.type(nameInput(), 'S')
    await userEvent.click(saveButton())

    expect(await screen.findByText('Display name must be at least 2 characters')).toBeInTheDocument()
    expect(nameInput()).toHaveAttribute('aria-invalid', 'true')
    expect(nameInput()).toHaveFocus()
    expect(nameInput()).toHaveValue('S') // nothing the user typed is lost
  })

  it('shows a network error without losing what was typed', async () => {
    updateMeMock.mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', "Can't reach the SwapSpace server."))
    renderProfile()

    await userEvent.type(bioInput(), 'Happy to help with SQL')
    await userEvent.click(saveButton())

    expect(await screen.findByRole('alert')).toHaveTextContent("Can't reach the SwapSpace server.")
    expect(bioInput()).toHaveValue('Happy to help with SQL')
    expect(saveButton()).toBeEnabled() // can try again
  })

  it('can discard unsaved changes', async () => {
    renderProfile({ ...SARA, displayName: 'Sara K.' })

    await userEvent.clear(nameInput())
    await userEvent.type(nameInput(), 'Someone else')
    await userEvent.click(screen.getByRole('button', { name: 'Discard changes' }))

    expect(nameInput()).toHaveValue('Sara K.')
    expect(saveButton()).toBeDisabled()
  })

  it('counts characters and flags text that is too long', async () => {
    renderProfile()

    await userEvent.type(nameInput(), 'x'.repeat(51))

    expect(screen.getByText(/51\/50/)).toHaveClass('error-text')
  })

  it('previews the public profile without the email', async () => {
    renderProfile()
    await userEvent.type(nameInput(), 'Sara K.')

    const preview = screen.getByRole('complementary', { name: 'Preview: how others see you' })
    expect(preview).toHaveTextContent('Sara K.')
    expect(preview).not.toHaveTextContent(SARA.email)
  })

  it('sends signed-out visitors to log in first', () => {
    renderWithAuth(<ProfilePage />, { path: '/profile' })
    expect(screen.getByTestId('location')).toHaveTextContent('/login?next=%2Fprofile')
  })
})

describe('ProfilePage: campus', () => {
  it('lists the campuses from the API plus "Not saying", with the current one chosen', async () => {
    renderProfile({ ...SARA, displayName: 'Sara K.', campus: DHAMTOUR })

    const group = await screen.findByRole('group', { name: 'Campus (optional)' })
    expect(screen.getByRole('radio', { name: 'Dhamtour' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Main campus' })).not.toBeChecked()
    expect(screen.getByRole('radio', { name: 'Not saying' })).not.toBeChecked()
    expect(group).toHaveAccessibleDescription(/same campus/)
  })

  it('saves only the campus when only the campus changed', async () => {
    const user = userEvent.setup()
    updateMeMock.mockResolvedValue({ ...SARA, displayName: 'Sara K.', campus: MAIN })
    renderProfile({ ...SARA, displayName: 'Sara K.', campus: DHAMTOUR })

    await user.click(await screen.findByRole('radio', { name: 'Main campus' }))
    await user.click(saveButton())

    expect(updateMeMock).toHaveBeenCalledWith({ campusId: MAIN.id })
    expect(await screen.findByText('Profile saved')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Main campus' })).toBeChecked()
  })

  it('"Not saying" sends null', async () => {
    const user = userEvent.setup()
    updateMeMock.mockResolvedValue({ ...SARA, displayName: 'Sara K.', campus: null })
    renderProfile({ ...SARA, displayName: 'Sara K.', campus: DHAMTOUR })

    await user.click(await screen.findByRole('radio', { name: 'Not saying' }))
    await user.click(saveButton())

    expect(updateMeMock).toHaveBeenCalledWith({ campusId: null })
  })

  it('still works when the campus list fails to load (the rest of the form stays usable)', async () => {
    vi.mocked(getCampuses).mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', "Can't reach the SwapSpace server."))
    renderProfile({ ...SARA, displayName: 'Sara K.' })

    expect(await screen.findByText(/couldn't load the campus list/)).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Campus (optional)' })).not.toBeInTheDocument()
    expect(nameInput()).toBeEnabled()
  })
})
