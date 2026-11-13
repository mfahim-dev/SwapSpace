import { useState } from 'react'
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
    <section className="card photo-card" aria-labelledby="photo-heading">
      <div className="photo-card__top">
        <Avatar name={profile.displayName} fallback={emailName(profile.email)} photoUrl={photo.url} size="xl" />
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
              Optional. A real photo helps the people you exchange with recognise you at the handover.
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

      {photo.configured && options && (
        <div className="form-actions">
          <button type="button" className="button button--secondary" onClick={() => setUploading(true)}>
            <Icon name={hasPhoto ? 'refresh' : 'plus'} size={18} /> {hasPhoto ? 'Replace photo' : 'Add photo'}
          </button>
          {hasPhoto && (
            <button
              type="button"
              className="button button--secondary"
              onClick={() => setRemoving(true)}
              disabled={busy}
            >
              Remove photo
            </button>
          )}
        </div>
      )}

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
