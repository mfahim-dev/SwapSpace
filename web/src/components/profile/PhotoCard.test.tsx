import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { deletePhoto, uploadPhoto, type MyPhoto, type PhotoOptions } from '../../api/profiles'
import { cropToBlob, loadImageFile } from '../../lib/photoCrop'
import { renderWithAuth, SARA } from '../../test/renderWithAuth'
import { PhotoCard } from './PhotoCard'

vi.mock('../../api/profiles', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/profiles')>()),
  uploadPhoto: vi.fn(),
  deletePhoto: vi.fn(),
}))
// jsdom can't decode images or draw on a canvas: the crop maths are tested on their own.
vi.mock('../../lib/photoCrop', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/photoCrop')>()),
  loadImageFile: vi.fn(),
  cropToBlob: vi.fn(),
}))

// jsdom has no showModal; the dialogs only need open/close.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}
HTMLDialogElement.prototype.close = function () {
  this.open = false
}

const OPTIONS: PhotoOptions = {
  rules: ['A recent photo of you, on your own', 'Your face clearly visible and in the middle'],
  confirmation: 'This is a real, recent photo of me, and my face is clearly visible.',
  maxBytes: 5 * 1024 * 1024,
  minSide: 256,
  outputSize: 512,
  types: ['image/jpeg', 'image/png', 'image/webp'],
  rejectReasons: [],
  statusLabels: {},
  reviewRequired: false, // the pilot: photos go live at once
}
const VISIBILITIES = [
  { value: 'everyone', label: 'Everyone on campus', description: 'Any signed-in student' },
  { value: 'partners', label: 'Exchange partners', description: 'Students you have an accepted exchange with' },
]
const EMPTY: MyPhoto = { url: null, visibility: 'partners', pending: null, decision: null, configured: true }

function renderCard(photo: MyPhoto, onPhotoChange = vi.fn()) {
  renderWithAuth(
    <PhotoCard
      profile={{ ...SARA, displayName: 'Sara K.' }}
      photo={photo}
      options={OPTIONS}
      visibilities={VISIBILITIES}
      onPhotoChange={onPhotoChange}
      onProfileChange={vi.fn()}
    />,
  )
  return onPhotoChange
}

beforeEach(() => {
  vi.mocked(uploadPhoto).mockReset()
  vi.mocked(deletePhoto).mockReset()
  vi.mocked(loadImageFile).mockReset()
  vi.mocked(cropToBlob).mockReset()
})

describe('PhotoCard', () => {
  it('says a waiting photo is only visible to you, and the current one stays', () => {
    renderCard({
      ...EMPTY,
      url: 'https://signed/now.webp',
      pending: { url: 'https://signed/new.webp', submittedAt: '2026-11-13T10:00:00.000Z' },
    })
    expect(screen.getByText('Waiting for approval')).toBeInTheDocument()
    expect(screen.getByText(/Only you can see it until a moderator approves it/)).toBeInTheDocument()
    expect(screen.getByText(/Your current photo stays until then/)).toBeInTheDocument()
  })

  it("shows a moderator's “no” in the API's words", () => {
    renderCard({
      ...EMPTY,
      decision: {
        status: 'rejected',
        statusLabel: 'Not approved',
        reasonLabel: "Your face isn't clearly visible",
        at: '2026-11-13T10:00:00.000Z',
      },
    })
    expect(screen.getByText('Not approved')).toBeInTheDocument()
    expect(screen.getByText(/Your face isn't clearly visible/)).toBeInTheDocument()
  })

  it('says so when photo uploads are not set up on the server (no buttons)', () => {
    renderCard({ ...EMPTY, configured: false })
    expect(screen.getByText(/aren’t set up on this server yet/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /profile photo/ })).not.toBeInTheDocument()
  })

  it('the pencil menu also offers a new upload, and Esc closes it back to the pencil', async () => {
    const user = userEvent.setup()
    renderCard({ ...EMPTY, url: 'https://signed/now.webp' })
    const pencil = screen.getByRole('button', { name: 'Change profile photo' })

    await user.click(pencil)
    expect(screen.getByRole('menuitem', { name: 'Upload a new photo' })).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(pencil).toHaveFocus()

    await user.click(pencil)
    await user.click(screen.getByRole('menuitem', { name: 'Upload a new photo' }))
    expect(screen.getByRole('dialog', { name: 'Add a profile photo', hidden: true })).toHaveAttribute('open')
  })

  it('asks before removing, then removes', async () => {
    const user = userEvent.setup()
    vi.mocked(deletePhoto).mockResolvedValue(EMPTY)
    const onPhotoChange = renderCard({ ...EMPTY, url: 'https://signed/now.webp' })

    // The pencil on the avatar opens a small menu when there is a photo.
    await user.click(screen.getByRole('button', { name: 'Change profile photo' }))
    await user.click(screen.getByRole('menuitem', { name: 'Remove photo' }))
    await user.click(screen.getByRole('button', { name: 'Yes, remove it' }))

    expect(deletePhoto).toHaveBeenCalled()
    expect(onPhotoChange).toHaveBeenCalledWith(EMPTY)
    expect(await screen.findByText(/Others see your initials again/)).toBeInTheDocument()
  })
})

describe('Upload dialog', () => {
  it('says a moderator checks it first when the server requires review', async () => {
    renderWithAuth(
      <PhotoCard
        profile={{ ...SARA, displayName: 'Sara K.' }}
        photo={EMPTY}
        options={{ ...OPTIONS, reviewRequired: true }}
        visibilities={VISIBILITIES}
        onPhotoChange={vi.fn()}
        onProfileChange={vi.fn()}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Add a profile photo' }))
    const dialog = screen.getByRole('dialog', { name: 'Add a profile photo', hidden: true })
    expect(within(dialog).getByText(/A moderator checks it first/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Send for approval', hidden: true })).toBeInTheDocument()
  })

  async function openDialog() {
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Add a profile photo' }))
    return { user, dialog: screen.getByRole('dialog', { name: 'Add a profile photo', hidden: true }) }
  }

  it('shows the rules, and asks for a photo and the confirmation before sending', async () => {
    renderCard(EMPTY)
    const { user, dialog } = await openDialog()

    expect(within(dialog).getByText('A recent photo of you, on your own')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Use this photo', hidden: true }))

    expect(within(dialog).getByText('Choose a photo first.')).toBeInTheDocument()
    expect(within(dialog).getByText(/Tick the box to confirm/)).toBeInTheDocument()
    expect(uploadPhoto).not.toHaveBeenCalled()
  })

  it('refuses other file types before uploading anything', async () => {
    renderCard(EMPTY)
    const { user, dialog } = await openDialog()

    // applyAccept: false = like dropping any file, so the page's own check is what's tested.
    await userEvent
      .setup({ applyAccept: false })
      .upload(
        within(dialog).getByLabelText(/Choose a photo/, { selector: 'input' }),
        new File(['x'], 'scan.heic', { type: 'image/heic' }),
      )

    expect(within(dialog).getByText(/Choose a JPEG, PNG or WebP photo/)).toBeInTheDocument()
    expect(loadImageFile).not.toHaveBeenCalled()
    void user
  })

  it('crops, sends the crop with the chosen visibility, and it is on the profile at once', async () => {
    const img = Object.assign(document.createElement('img'), { src: 'blob:photo' })
    Object.defineProperty(img, 'naturalWidth', { value: 1200 })
    Object.defineProperty(img, 'naturalHeight', { value: 800 })
    vi.mocked(loadImageFile).mockResolvedValue(img)
    const blob = new Blob(['jpeg'], { type: 'image/jpeg' })
    vi.mocked(cropToBlob).mockResolvedValue(blob)
    const live = { ...EMPTY, url: 'https://signed/new.webp', visibility: 'everyone' as const }
    vi.mocked(uploadPhoto).mockResolvedValue(live)
    const onPhotoChange = renderCard(EMPTY)
    const { user, dialog } = await openDialog()

    await user.upload(
      within(dialog).getByLabelText(/Choose a photo/, { selector: 'input' }),
      new File(['x'], 'me.jpg', { type: 'image/jpeg' }),
    )
    expect(await within(dialog).findByRole('group', { name: 'Photo position', hidden: true })).toBeInTheDocument()
    await user.click(within(dialog).getByRole('radio', { name: 'Everyone on campus', hidden: true }))
    await user.click(within(dialog).getByRole('checkbox', { hidden: true }))
    await user.click(within(dialog).getByRole('button', { name: 'Use this photo', hidden: true }))

    expect(cropToBlob).toHaveBeenCalledWith(img, expect.objectContaining({ zoom: 1 }), 256, 512)
    expect(uploadPhoto).toHaveBeenCalledWith(blob, 'everyone')
    expect(onPhotoChange).toHaveBeenCalledWith(live)
    expect(await screen.findByText('Your new photo is on your profile now.')).toBeInTheDocument()
  })
})
