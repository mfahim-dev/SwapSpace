import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { getProfile, getProfileOptions, type PublicProfile } from '../api/profiles'
import { renderWithAuth, SARA, SIGNED_IN } from '../test/renderWithAuth'
import { PersonPage } from './PersonPage'

vi.mock('../api/profiles', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/profiles')>()),
  getProfile: vi.fn(),
  getProfileOptions: vi.fn(),
}))
// The report dialog loads its reasons only when opened.
vi.mock('../api/reports', () => ({
  getReportOptions: vi.fn(() => new Promise(() => {})),
  loadReportOptions: vi.fn(() => new Promise(() => {})),
  createReport: vi.fn(),
}))

// Fictional student.
const ALI: PublicProfile = {
  id: '1c7a4b63-7b5f-4d9f-8e2f-3a7d2c0b8f22',
  displayName: 'Ali Raza',
  headline: 'SQL help after class',
  bio: 'Third year, happy to explain joins.',
  campus: { id: 'c1', slug: 'dhamtour', name: 'Dhamtour', description: null },
  photoUrl: null,
  details: {
    programme: { id: 'p1', code: 'BCS', name: 'BS Computer Science' },
    semester: null,
    languages: [
      { value: 'english', label: 'English' },
      { value: 'urdu', label: 'Urdu' },
    ],
    gender: null,
  },
  visibility: null,
  youExchanged: true,
  memberSince: '2026-11-01T10:00:00.000Z',
  activeListings: 2,
  openNeeds: 1,
  viewerCan: { report: true, edit: false },
}

beforeEach(() => {
  vi.mocked(getProfile).mockReset().mockResolvedValue(ALI)
  vi.mocked(getProfileOptions)
    .mockReset()
    .mockResolvedValue({
      visibilities: [
        { value: 'everyone', label: 'Everyone on campus', description: '' },
        { value: 'partners', label: 'Exchange partners', description: '' },
        { value: 'only_me', label: 'Only me', description: '' },
      ],
    } as never)
})

function renderPerson(id = ALI.id) {
  return renderWithAuth(<PersonPage />, {
    path: '/people/:id',
    route: `/people/${id}`,
    session: SIGNED_IN,
    account: { status: 'ready', profile: { ...SARA, displayName: 'Sara K.' } },
  })
}

describe('PersonPage', () => {
  it('shows what the API sent: name, headline, campus, shared details, activity', async () => {
    renderPerson()

    expect(await screen.findByRole('heading', { level: 1, name: 'Ali Raza' })).toBeInTheDocument()
    expect(screen.getByText('SQL help after class')).toBeInTheDocument()
    expect(screen.getByText(/Dhamtour · Member since/)).toBeInTheDocument()
    expect(screen.getByText('BS Computer Science (BCS)')).toBeInTheDocument()
    expect(screen.getByText('English, Urdu')).toBeInTheDocument()
    expect(screen.queryByText('Semester')).not.toBeInTheDocument() // not shared with this viewer
    expect(screen.getByText("You've exchanged before")).toBeInTheDocument()
    expect(screen.getByText('active listings')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Report Ali Raza' })).toBeInTheDocument()
  })

  it('on your own profile, says who sees each detail and links to editing (no report button)', async () => {
    vi.mocked(getProfile).mockResolvedValue({
      ...ALI,
      youExchanged: false,
      visibility: { programme: 'everyone', semester: 'partners', languages: 'only_me', gender: 'only_me' },
      viewerCan: { report: false, edit: true },
    })
    renderPerson()

    expect(await screen.findByText(/This is your public profile/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Edit your profile' })).toHaveAttribute('href', '/profile')
    expect(await screen.findByText('Everyone on campus')).toBeInTheDocument()
    expect(screen.getByText('Only me')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Report/ })).not.toBeInTheDocument()
    // The pencil on your own avatar goes to the photo settings.
    expect(screen.getByRole('link', { name: 'Add a profile photo' })).toHaveAttribute('href', '/profile#photo')
  })

  it("has no pencil on someone else's avatar", async () => {
    renderPerson()
    await screen.findByRole('heading', { level: 1, name: 'Ali Raza' })
    expect(screen.queryByRole('link', { name: /profile photo/ })).not.toBeInTheDocument()
  })

  it('shows "Profile not found" for a 404', async () => {
    vi.mocked(getProfile).mockRejectedValue(new ApiError(404, 'NOT_FOUND', 'Profile not found'))
    renderPerson()

    expect(await screen.findByRole('heading', { name: 'Profile not found' })).toBeInTheDocument()
  })
})
