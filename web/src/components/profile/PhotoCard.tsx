import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { ApiError } from '../../api/client'
import { updateMe, type MyProfile } from '../../api/me'
import { deletePhoto, type MyPhoto, type PhotoOptions, type VisibilityOption } from '../../api/profiles'
import { errorMessage } from '../../lib/errorMessage'
import { formatDate } from '../../lib/format'
import { emailName } from '../../lib/displayEmail'
import { Avatar } from '../ui/Avatar'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { Alert } from '../ui/Feedback'
import { Icon } from '../ui/Icon'
import { SelectMenu } from '../ui/SelectMenu'
import { EditableAvatar } from './EditableAvatar'
import { PhotoUploadDialog } from './PhotoUploadDialog'

interface PhotoCardProps {
  profile: MyProfile
  photo: MyPhoto
  options: PhotoOptions | null
  visibilities: VisibilityOption[]
  onPhotoChange: (photo: MyPhoto) => void // after an upload or removal
  onProfileChange: (profile: MyProfile) => void // after changing who sees it
}

// PRF-01 "Profile photo": what others see now, a photo waiting for approval, the last
// moderator "no", and the actions. Its changes save at once (separate from the form below).
export function PhotoCard({ profile, photo, options, visibilities, onPhotoChange, onProfileChange }: PhotoCardProps) {
  const [uploading, setUploading] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  const hasPhoto = Boolean(photo.url || photo.pending)
  const seenBy = visibilities.find((v) => v.value === photo.visibility)

  async function remove() {
    setBusy(true)
    try {
      onPhotoChange(await deletePhoto())
      setStatus({ tone: 'success', text: 'Your photo was removed. Others see your initials again.' })
    } catch (err) {
      setStatus({ tone: 'error', text: errorMessage(err) })
    } finally {
      setBusy(false)
      setRemoving(false)
    }
  }

  async function changeVisibility(value: string) {
    setStatus(null)
    try {
      const updated = await updateMe({ photoVisibility: value as 'everyone' | 'partners' })
      onProfileChange(updated)
      setStatus({
        tone: 'success',
        text: `Saved. ${visibilities.find((v) => v.value === value)?.label ?? ''} can see your photo.`,
      })
    } catch (err) {
      setStatus({ tone: 'error', text: err instanceof ApiError ? err.message : 'Couldn’t save. Please try again.' })
    }
  }

  return (
    <section id="photo" className="card photo-card" aria-labelledby="photo-heading">
      <div className="photo-card__top">
        <EditableAvatar
          action={
            photo.configured && options ? (
              <PhotoMenu
                hasPhoto={hasPhoto}
                onUpload={() => setUploading(true)}
                onRemove={() => setRemoving(true)}
                disabled={busy}
              />
            ) : null
          }
        >
          <Avatar name={profile.displayName} fallback={emailName(profile.email)} photoUrl={photo.url} size="xl" />
        </EditableAvatar>
        <div className="photo-card__text">
          <h2 id="photo-heading">Profile photo</h2>
          {!photo.configured ? (
            <p className="small muted">Photo uploads aren’t set up on this server yet.</p>
          ) : hasPhoto ? (
            <div className="photo-card__status small">
              {photo.url && (
                <span className="badge badge--success">{options?.reviewRequired ? 'Approved' : 'On your profile'}</span>
              )}
              {/* Who sees it, changed in place (saves at once), like the details below. */}
              {visibilities.length > 0 ? (
                <SelectMenu
                  compact
                  label="Who can see your photo"
                  placeholder="Choose"
                  options={visibilities.map((v) => ({ value: v.value, label: v.label, description: v.description }))}
                  value={photo.visibility}
                  valueIcon={photo.visibility === 'everyone' ? 'users' : 'swap'}
                  onChange={(v) => void changeVisibility(v)}
                />
              ) : (
                <span className="muted">Seen by: {seenBy?.label ?? photo.visibility}</span>
              )}
            </div>
          ) : (
            <p className="small muted">
              Optional. A real photo helps the people you exchange with recognise you at the handover. Use the pencil on
              the picture to add one.
            </p>
          )}
        </div>
      </div>

      {photo.pending && (
        <div className="photo-card__pending">
          <Avatar
            name={profile.displayName}
            fallback={emailName(profile.email)}
            photoUrl={photo.pending.url}
            size="lg"
          />
          <p className="small">
            <span className="badge badge--warning">Waiting for approval</span>
            <br />
            Sent {formatDate(photo.pending.submittedAt)}. Only you can see it until a moderator approves it.
            {photo.url ? ' Your current photo stays until then.' : ''}
          </p>
        </div>
      )}

      {photo.decision && (
        <Alert tone="warning" title={photo.decision.statusLabel}>
          <p>
            {photo.decision.reasonLabel ? `${photo.decision.reasonLabel}. ` : ''}
            You can upload a different photo.
          </p>
        </Alert>
      )}

      <div role="status">
        {status && (
          <p className={`status-line status-line--${status.tone === 'success' ? 'success' : 'danger'}`}>
            <Icon name={status.tone === 'success' ? 'checkCircle' : 'alert'} size={18} />
            <span>{status.text}</span>
          </p>
        )}
      </div>

      {options && (
        <PhotoUploadDialog
          open={uploading}
          options={options}
          visibilities={visibilities}
          currentVisibility={photo.visibility}
          onClose={() => setUploading(false)}
          onUploaded={(next) => {
            setUploading(false)
            onPhotoChange(next)
            setStatus({
              tone: 'success',
              text: next.pending
                ? 'Sent for approval. A moderator will check it soon.'
                : 'Your new photo is on your profile now.',
            })
          }}
        />
      )}

      <ConfirmDialog
        open={removing}
        title="Remove your photo?"
        confirmLabel="Yes, remove it"
        busyLabel="Removing…"
        tone="danger"
        busy={busy}
        onConfirm={() => void remove()}
        onCancel={() => setRemoving(false)}
      >
        <p>
          It disappears everywhere at once{photo.pending ? ', including the one waiting for approval' : ''}. Others see
          your initials. You can add a new photo later.
        </p>
      </ConfirmDialog>
    </section>
  )
}

// The pencil on the avatar. No photo yet: it opens the upload straight away. With a photo:
// a small menu (WAI-ARIA menu button): Upload a new photo · Remove photo. Arrow keys move,
// Esc closes and returns focus to the pencil, a click outside closes.
function PhotoMenu({
  hasPhoto,
  onUpload,
  onRemove,
  disabled,
}: {
  hasPhoto: boolean
  onUpload: () => void
  onRemove: () => void
  disabled: boolean
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLSpanElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const label = hasPhoto ? 'Change profile photo' : 'Add a profile photo'

  useEffect(() => {
    if (!open) return
    rootRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  function close() {
    setOpen(false)
    buttonRef.current?.focus()
  }

  function onMenuKey(event: KeyboardEvent<HTMLDivElement>) {
    const items = [...(rootRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]
    const index = items.indexOf(document.activeElement as HTMLElement)
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const next = (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
      items[next]?.focus()
    } else if (event.key === 'Tab') {
      setOpen(false)
    }
  }

  function pick(action: () => void) {
    setOpen(false)
    action()
  }

  return (
    <span ref={rootRef} className="avatar-edit__menu-root">
      <button
        ref={buttonRef}
        type="button"
        className="avatar-edit__button"
        aria-label={label}
        title={label}
        aria-haspopup={hasPhoto ? 'menu' : undefined}
        aria-expanded={hasPhoto ? open : undefined}
        disabled={disabled}
        onClick={() => (hasPhoto ? setOpen((o) => !o) : onUpload())}
      >
        <Icon name="edit" size={14} />
      </button>
      {open && (
        <div role="menu" aria-label={label} className="avatar-edit__menu" onKeyDown={onMenuKey}>
          <button type="button" role="menuitem" className="avatar-edit__item" onClick={() => pick(onUpload)}>
            <Icon name="refresh" size={16} /> Upload a new photo
          </button>
          <button
            type="button"
            role="menuitem"
            className="avatar-edit__item avatar-edit__item--danger"
            onClick={() => pick(onRemove)}
          >
            <Icon name="x" size={16} /> Remove photo
          </button>
        </div>
      )}
    </span>
  )
}
