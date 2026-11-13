import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { decidePhoto, listPhotos, type AdminPhoto } from '../../api/photoReview'
import { getProfileOptions } from '../../api/profiles'
import { MEMBER, MODERATOR } from '../../test/moderationFixtures'
import { renderWithAuth, SIGNED_IN } from '../../test/renderWithAuth'
import { PhotosPage } from './PhotosPage'

vi.mock('../../api/photoReview', () => ({ listPhotos: vi.fn(), decidePhoto: vi.fn() }))
vi.mock('../../api/profiles', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/profiles')>()),
  getProfileOptions: vi.fn(),
}))
const listMock = vi.mocked(listPhotos)
const decideMock = vi.mocked(decidePhoto)

HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}
HTMLDialogElement.prototype.close = function () {
  this.open = false
}

// A fictional student's waiting photo.
const photo = (over: Partial<AdminPhoto> = {}): AdminPhoto => ({
  id: '3e9c6d85-9d7b-4fb0-8a4b-5c9f4e2d0b44',
  status: 'pending',
  statusLabel: 'Waiting for approval',
  url: 'https://signed.example/p.webp',
  person: { id: '1c7a4b63-7b5f-4d9f-8e2f-3a7d2c0b8f22', displayName: 'Ali Raza', email: 'fa23-bcs-012@cuiatd.edu.pk' },
  visibility: 'everyone',
  submittedAt: '2026-11-13T10:00:00.000Z',
  decidedAt: null,
  reasonLabel: null,
  viewerCan: { approve: true, reject: true, remove: false },
  blockedBecause: null,
  ...over,
})
const page = (items: AdminPhoto[]) => ({ items, page: 1, limit: 20, total: items.length, totalPages: 1 })

beforeEach(() => {
  listMock.mockReset().mockResolvedValue(page([photo()]))
  decideMock.mockReset()
  vi.mocked(getProfileOptions)
    .mockReset()
    .mockResolvedValue({
      photoVisibilities: [{ value: 'everyone', label: 'Everyone on campus', description: '' }],
      photo: {
        rules: ['A recent photo of you, on your own'],
        rejectReasons: [{ value: 'face_not_visible', label: "Your face isn't clearly visible" }],
        reviewRequired: true, // most tests: the review queue (PHOTO_REVIEW=on)
      },
    } as never)
})

function renderPhotos(profile: object = MODERATOR, route = '/moderation/photos') {
  return renderWithAuth(<PhotosPage />, {
    path: '/moderation/photos',
    route,
    session: SIGNED_IN,
    account: { status: 'ready', profile: profile as typeof MODERATOR },
  })
}

describe('PhotosPage (MOD-04)', () => {
  it('is "Page not found" for members, without asking the API', async () => {
    renderPhotos(MEMBER)
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    expect(listMock).not.toHaveBeenCalled()
  })

  it('lists waiting photos with who sent them and who will see them', async () => {
    renderPhotos()

    expect(await screen.findByRole('img', { name: 'Profile photo sent by Ali Raza' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ali Raza' })).toHaveAttribute(
      'href',
      '/people/1c7a4b63-7b5f-4d9f-8e2f-3a7d2c0b8f22',
    )
    expect(screen.getByText(/FA23-BCS-012@cuiatd.edu.pk/)).toBeInTheDocument()
    expect(await screen.findByText(/Seen by: Everyone on campus/)).toBeInTheDocument()
    expect(listMock).toHaveBeenCalledWith({ status: 'pending', page: 1, userId: undefined })
  })

  it('approves in one click and says what changed', async () => {
    decideMock.mockResolvedValue(photo({ status: 'approved' }))
    renderPhotos()

    await userEvent.click(await screen.findByRole('button', { name: 'Approve' }))

    expect(decideMock).toHaveBeenCalledWith('3e9c6d85-9d7b-4fb0-8a4b-5c9f4e2d0b44', 'approve')
    expect(await screen.findByText(/Approved. Ali Raza’s photo now replaces their initials/)).toBeInTheDocument()
  })

  it('"Don’t approve" asks which rule it breaks, then sends the reason', async () => {
    const user = userEvent.setup()
    decideMock.mockResolvedValue(photo({ status: 'rejected' }))
    renderPhotos()

    await user.click(await screen.findByRole('button', { name: 'Don’t approve' }))
    const dialog = screen.getByRole('dialog', { name: /Don’t approve Ali Raza’s photo/, hidden: true })
    await user.click(within(dialog).getByRole('button', { name: 'Don’t approve', hidden: true }))
    expect(within(dialog).getByText('Choose a reason')).toBeInTheDocument()

    await user.click(within(dialog).getByRole('radio', { name: "Your face isn't clearly visible", hidden: true }))
    await user.click(within(dialog).getByRole('button', { name: 'Don’t approve', hidden: true }))

    expect(decideMock).toHaveBeenCalledWith('3e9c6d85-9d7b-4fb0-8a4b-5c9f4e2d0b44', 'reject', {
      reason: 'face_not_visible',
    })
    expect(await screen.findByText(/Ali Raza sees the reason and can upload another photo/)).toBeInTheDocument()
  })

  it('shows why you can’t decide about your own photo', async () => {
    listMock.mockResolvedValue(
      page([
        photo({
          viewerCan: { approve: false, reject: false, remove: false },
          blockedBecause: 'This is your own photo, so another staff member decides.',
        }),
      ]),
    )
    renderPhotos()

    expect(await screen.findByText('This is your own photo, so another staff member decides.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
  })

  it('says so in the API’s words when another moderator was faster', async () => {
    decideMock.mockRejectedValue(new ApiError(409, 'PHOTO_DECIDED', 'This photo was already handled (or replaced).'))
    renderPhotos()

    await userEvent.click(await screen.findByRole('button', { name: 'Approve' }))

    expect(await screen.findByText('This photo was already handled (or replaced).')).toBeInTheDocument()
  })

  it('without review (pilot default): only live photos, no Waiting tab, Remove only', async () => {
    vi.mocked(getProfileOptions).mockResolvedValue({
      photoVisibilities: [],
      photo: { rules: [], rejectReasons: [], reviewRequired: false },
    } as never)
    listMock.mockResolvedValue(
      page([photo({ status: 'approved', viewerCan: { approve: false, reject: false, remove: true } })]),
    )
    renderPhotos(MODERATOR, '/moderation/photos?status=pending')

    expect(await screen.findByRole('button', { name: 'Remove photo' })).toBeInTheDocument()
    expect(listMock).toHaveBeenCalledWith({ status: 'approved', page: 1, userId: undefined })
    expect(screen.queryByRole('link', { name: 'Waiting' })).not.toBeInTheDocument()
    expect(screen.getByText(/They go live at once/)).toBeInTheDocument()
  })

  it('opens one student’s approved photo from a report case (?user=)', async () => {
    listMock.mockResolvedValue(
      page([photo({ status: 'approved', viewerCan: { approve: false, reject: false, remove: true } })]),
    )
    renderPhotos(MODERATOR, '/moderation/photos?status=approved&user=1c7a4b63-7b5f-4d9f-8e2f-3a7d2c0b8f22')

    expect(await screen.findByRole('button', { name: 'Remove photo' })).toBeInTheDocument()
    expect(listMock).toHaveBeenCalledWith({
      status: 'approved',
      page: 1,
      userId: '1c7a4b63-7b5f-4d9f-8e2f-3a7d2c0b8f22',
    })
    expect(screen.getByRole('link', { name: 'Show everyone’s photos' })).toBeInTheDocument()
  })
})
