import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { getCampuses } from '../api/campuses'
import { updateMe, type MyProfile } from '../api/me'
import { getProfileOptions, type ProfileOptions } from '../api/profiles'
import { renderWithAuth, SARA, SIGNED_IN } from '../test/renderWithAuth'
import { ProfilePage } from './ProfilePage'

// Only the network call is faked; validationIssues() stays real.
vi.mock('../api/me', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/me')>()),
  updateMe: vi.fn(),
}))
const updateMeMock = vi.mocked(updateMe)
vi.mock('../api/campuses', () => ({ getCampuses: vi.fn() }))
vi.mock('../api/profiles', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/profiles')>()),
  getProfileOptions: vi.fn(),
}))
// Same shape as GET /profile-options (fictional subset of the lists).
const OPTIONS: ProfileOptions = {
  semesters: [
    { value: '5', label: 'Semester 5' },
    { value: '6', label: 'Semester 6' },
    { value: 'graduated', label: 'Graduated' },
  ],
  languages: [
    { value: 'english', label: 'English' },
    { value: 'urdu', label: 'Urdu' },
    { value: 'hindko', label: 'Hindko' },
  ],
  genders: [
    { value: 'female', label: 'Female' },
    { value: 'male', label: 'Male' },
  ],
  visibilities: [
    { value: 'everyone', label: 'Everyone on campus', description: 'Any signed-in student' },
    { value: 'partners', label: 'Exchange partners', description: 'Students you have an accepted exchange with' },
    { value: 'only_me', label: 'Only me', description: 'Nobody else sees it' },
  ],
  detailFields: ['programme', 'semester', 'languages', 'gender'],
  defaultVisibility: { programme: 'everyone', semester: 'everyone', languages: 'everyone', gender: 'only_me' },
  photoVisibilities: [],
  limits: { headlineMax: 80, bioMax: 300, languagesMax: 6 },
}
const BCS = 'BS Computer Science'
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
  vi.mocked(getProfileOptions).mockReset().mockResolvedValue(OPTIONS)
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
    // (The photo card has its own status region, so look for the message itself.)
    expect(await screen.findByText('Profile saved')).toBeInTheDocument()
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
  it('lists the campuses from the API (no "Not saying": campus is required), with the current one chosen', async () => {
    renderProfile({ ...SARA, displayName: 'Sara K.', campus: DHAMTOUR })

    const group = await screen.findByRole('group', { name: 'Campus' })
    expect(screen.getByRole('radio', { name: 'Dhamtour' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Main campus' })).not.toBeChecked()
    expect(screen.queryByRole('radio', { name: 'Not saying' })).not.toBeInTheDocument()
    expect(group).toHaveAccessibleDescription(/Needed before you post or request/)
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

  it('still works when the campus list fails to load (the rest of the form stays usable)', async () => {
    vi.mocked(getCampuses).mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', "Can't reach the SwapSpace server."))
    renderProfile({ ...SARA, displayName: 'Sara K.' })

    expect(await screen.findByText(/couldn't load the campus list/)).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Campus' })).not.toBeInTheDocument()
    expect(nameInput()).toBeEnabled()
  })
})

describe('ProfilePage: study details', () => {
  it('offers the suggested programme and semester, and saves them only after "Use"', async () => {
    const user = userEvent.setup()
    updateMeMock.mockResolvedValue({ ...SARA, programme: BCS, semester: '6' })
    renderProfile({ ...SARA, displayName: 'Sara K.', suggested: { programme: BCS, semester: '6' } })

    const useProgramme = await screen.findByRole('button', { name: 'Use BS Computer Science' })
    expect(saveButton()).toBeDisabled() // a suggestion is never saved by itself

    await user.click(useProgramme)
    await user.click(screen.getByRole('button', { name: 'Use Semester 6' }))
    await user.click(saveButton())

    expect(screen.getByRole('textbox', { name: 'Programme' })).toHaveValue(BCS)
    expect(updateMeMock).toHaveBeenCalledWith({ programme: BCS, semester: '6' })
  })

  it('adds languages from the menu (kept in list order) and can remove one', async () => {
    const user = userEvent.setup()
    updateMeMock.mockResolvedValue(SARA)
    renderProfile({ ...SARA, displayName: 'Sara K.' })

    await user.click(await screen.findByRole('combobox', { name: 'Languages' }))
    await user.click(screen.getByRole('option', { name: 'Urdu' }))
    await user.click(screen.getByRole('combobox', { name: 'Languages' }))
    await user.click(screen.getByRole('option', { name: 'Hindko' }))
    await user.click(screen.getByRole('combobox', { name: 'Languages' }))
    await user.click(screen.getByRole('option', { name: 'English' }))
    await user.click(screen.getByRole('button', { name: 'Remove Hindko' }))
    await user.click(saveButton())

    expect(updateMeMock).toHaveBeenCalledWith({ languages: ['english', 'urdu'] })
  })

  it('one "who can see these details" setting applies to all four details', async () => {
    const user = userEvent.setup()
    updateMeMock.mockResolvedValue(SARA)
    renderProfile({ ...SARA, displayName: 'Sara K.' })

    await user.click(await screen.findByRole('combobox', { name: 'Who can see these details' }))
    await user.click(screen.getByRole('option', { name: /Exchange partners/ }))
    await user.click(saveButton())

    expect(updateMeMock).toHaveBeenCalledWith({
      visibility: { programme: 'partners', semester: 'partners', languages: 'partners', gender: 'partners' },
    })
  })

  it('says "Mixed" when filled-in details have different settings (from before), and explains each option', async () => {
    const user = userEvent.setup()
    renderProfile({
      ...SARA,
      displayName: 'Sara K.',
      programme: BCS,
      semester: '6',
      visibility: { programme: 'everyone', semester: 'partners', languages: 'everyone', gender: 'only_me' },
    })

    const menu = await screen.findByRole('combobox', { name: 'Who can see these details' })
    expect(menu).toHaveTextContent('Mixed: choose one')

    await user.click(menu)
    expect(screen.getByRole('option', { name: /Exchange partners/ })).toHaveTextContent(
      'Students you have an accepted exchange with',
    )
  })

  it('ignores empty details: a profile with only a programme shows its setting', async () => {
    renderProfile({
      ...SARA,
      displayName: 'Sara K.',
      programme: BCS,
      visibility: { programme: 'partners', semester: 'everyone', languages: 'everyone', gender: 'only_me' },
    })
    expect(await screen.findByRole('combobox', { name: 'Who can see these details' })).toHaveTextContent(
      'Exchange partners',
    )
  })

  it('clears a detail with "Prefer not to say" (sent as null)', async () => {
    const user = userEvent.setup()
    updateMeMock.mockResolvedValue(SARA)
    renderProfile({ ...SARA, displayName: 'Sara K.', gender: 'female' })

    await user.click(await screen.findByRole('combobox', { name: 'Gender' }))
    await user.click(screen.getByRole('option', { name: 'Prefer not to say' }))
    await user.click(saveButton())

    expect(updateMeMock).toHaveBeenCalledWith({ gender: null })
  })

  it('previews only what everyone sees', async () => {
    renderProfile({
      ...SARA,
      displayName: 'Sara K.',
      headline: 'Python help after class',
      programme: BCS,
      semester: '6',
      visibility: { programme: 'everyone', semester: 'partners', languages: 'everyone', gender: 'only_me' },
    })

    const preview = screen.getByRole('complementary', { name: 'Preview: how others see you' })
    expect(await within(preview).findByText(/BS Computer Science/)).toBeInTheDocument()
    expect(preview).toHaveTextContent('Python help after class')
    expect(preview).not.toHaveTextContent('Semester 6') // partners only
  })

  it('lets the student type their programme (sent trimmed), and clears it when emptied', async () => {
    const user = userEvent.setup()
    updateMeMock.mockResolvedValue(SARA)
    renderProfile({ ...SARA, displayName: 'Sara K.' })

    const programme = await screen.findByRole('textbox', { name: 'Programme' })
    await user.type(programme, '  BS Software Engineering ')
    await user.click(saveButton())
    expect(updateMeMock).toHaveBeenLastCalledWith({ programme: 'BS Software Engineering' })
  })

  it('sends null when a saved programme is emptied', async () => {
    const user = userEvent.setup()
    updateMeMock.mockResolvedValue(SARA)
    renderProfile({ ...SARA, displayName: 'Sara K.', programme: BCS })

    await user.clear(await screen.findByRole('textbox', { name: 'Programme' }))
    await user.click(saveButton())
    expect(updateMeMock).toHaveBeenCalledWith({ programme: null })
  })

  it('says where a programme suggestion comes from (classmates, not the registration number)', async () => {
    renderProfile({ ...SARA, displayName: 'Sara K.', suggested: { programme: BCS, semester: null } })

    expect(await screen.findByText(/What classmates with your registration code wrote/)).toBeInTheDocument()
  })

  it("shows the API's message under the programme field", async () => {
    const user = userEvent.setup()
    updateMeMock.mockRejectedValue(
      new ApiError(400, 'VALIDATION_ERROR', 'Invalid input', {
        issues: [{ field: 'programme', message: 'Programme needs at least 2 characters' }],
      }),
    )
    renderProfile({ ...SARA, displayName: 'Sara K.' })

    await user.type(await screen.findByRole('textbox', { name: 'Programme' }), 'B')
    await user.click(saveButton())

    expect(await screen.findByText('Programme needs at least 2 characters')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Programme' })).toHaveFocus()
  })

  it('links to the public profile once there is a display name', () => {
    renderProfile({ ...SARA, displayName: 'Sara K.' })
    expect(screen.getByRole('link', { name: 'View your public profile' })).toHaveAttribute('href', `/people/${SARA.id}`)
  })
})
