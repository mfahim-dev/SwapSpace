import { useEffect, useRef, useState, type FormEvent } from 'react'
import { getCampuses } from '../api/campuses'
import { ApiError } from '../api/client'
import { updateMe, validationIssues, type MyProfile, type UpdateMyProfileInput } from '../api/me'
import { useAuth } from '../auth/AuthContext'
import { RequireSignedIn } from '../auth/RequireSignedIn'
import { ChoiceGroup } from '../components/ui/ChoiceGroup'
import { Alert, Spinner } from '../components/ui/Feedback'
import { TextAreaField, TextField } from '../components/ui/FormFields'
import { Icon } from '../components/ui/Icon'
import { displayEmail, emailName } from '../lib/displayEmail'
import { formatDate, roleLabel, statusLabel } from '../lib/format'
import { initials } from '../lib/initials'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { useLoader } from '../lib/useLoader'

// Shown as guidance only. The API enforces the real limits and its messages are shown as-is.
const NAME_LIMIT = 50
const BIO_LIMIT = 300

export function ProfilePage() {
  useDocumentTitle('Your profile')
  return <RequireSignedIn>{(profile) => <ProfileEditor profile={profile} />}</RequireSignedIn>
}

interface FieldErrors {
  displayName?: string
  bio?: string
  campusId?: string
}

// The "not saying" choice. '' in the form; sent to the API as null.
const NO_CAMPUS = ''

type SaveState = { kind: 'idle' } | { kind: 'saving' } | { kind: 'saved' } | { kind: 'error'; message: string }

function Counter({ length, limit, id }: { length: number; limit: number; id: string }) {
  const over = length > limit
  return (
    <span id={id} className={`small ${over ? 'error-text' : 'muted'}`} aria-live={over ? 'polite' : 'off'}>
      {length}/{limit}
      {over && <span className="visually-hidden"> characters, too long</span>}
    </span>
  )
}

function ProfileEditor({ profile }: { profile: MyProfile }) {
  const { setProfile } = useAuth()
  // The last version we know is saved. "Unsaved changes" compares against this.
  const [saved, setSaved] = useState(profile)
  const [displayName, setDisplayName] = useState(profile.displayName ?? '')
  const [bio, setBio] = useState(profile.bio ?? '')
  const [campusId, setCampusId] = useState(profile.campus?.id ?? NO_CAMPUS)
  // The list comes from the API (public, cached for 5 minutes), never hard-coded.
  const campuses = useLoader('campuses', getCampuses)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [save, setSave] = useState<SaveState>({ kind: 'idle' })
  const nameRef = useRef<HTMLInputElement>(null)
  const bioRef = useRef<HTMLTextAreaElement>(null)

  // Only send what actually changed (PATCH semantics).
  const changes: UpdateMyProfileInput = {}
  if (displayName !== (saved.displayName ?? '')) changes.displayName = displayName
  if (bio !== (saved.bio ?? '')) changes.bio = bio
  if (campusId !== (saved.campus?.id ?? NO_CAMPUS)) changes.campusId = campusId || null
  const dirty = Object.keys(changes).length > 0

  // Warn before closing the tab with unsaved edits (user control, error prevention).
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  function resetForm() {
    setDisplayName(saved.displayName ?? '')
    setBio(saved.bio ?? '')
    setCampusId(saved.campus?.id ?? NO_CAMPUS)
    setFieldErrors({})
    setSave({ kind: 'idle' })
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!dirty) return
    setFieldErrors({})
    setSave({ kind: 'saving' })

    try {
      const updated = await updateMe(changes)
      setSaved(updated)
      setProfile(updated) // the header and dashboard show the new name too
      setDisplayName(updated.displayName ?? '')
      setBio(updated.bio ?? '')
      setCampusId(updated.campus?.id ?? NO_CAMPUS)
      setSave({ kind: 'saved' })
    } catch (err) {
      if (err instanceof ApiError && err.code === 'VALIDATION_ERROR') {
        // Put each of the API's messages next to its field.
        const errors: FieldErrors = {}
        const other: string[] = []
        for (const issue of validationIssues(err.details)) {
          if (issue.field === 'displayName' || issue.field === 'bio' || issue.field === 'campusId')
            errors[issue.field] ??= issue.message
          else other.push(issue.message)
        }
        setFieldErrors(errors)
        setSave(other.length > 0 ? { kind: 'error', message: other.join(' ') } : { kind: 'idle' })
        if (errors.displayName) nameRef.current?.focus()
        else if (errors.bio) bioRef.current?.focus()
        return
      }
      const message = err instanceof ApiError ? err.message : 'Something went wrong. Please try again.'
      setSave({ kind: 'error', message })
    }
  }

  const previewName = displayName.trim() || null

  return (
    <div className="container page">
      <div className="page-header">
        <h1>Your profile</h1>
        <p className="muted">This is how other students will recognise you on listings and exchanges.</p>
      </div>

      <div className="profile-layout">
        <div className="profile-main">
          <section className="card" aria-labelledby="public-heading">
            <h2 id="public-heading">Public profile</h2>

            {save.kind === 'saved' && (
              <Alert tone="success" title="Profile saved">
                <p>Other students will see your changes right away.</p>
              </Alert>
            )}
            {save.kind === 'error' && (
              <Alert tone="error" title="Couldn't save your profile">
                <p>{save.message}</p>
              </Alert>
            )}

            <form className="form" onSubmit={(e) => void handleSubmit(e)} noValidate>
              <TextField
                ref={nameRef}
                label="Display name"
                name="displayName"
                autoComplete="nickname"
                placeholder="e.g. Sara K."
                hint="2–50 characters. Letters, numbers, spaces and . ' - _"
                aside={<Counter id="name-count" length={displayName.trim().length} limit={NAME_LIMIT} />}
                value={displayName}
                onChange={(e) => {
                  setDisplayName(e.target.value)
                  if (save.kind === 'saved') setSave({ kind: 'idle' })
                }}
                error={fieldErrors.displayName}
              />
              <TextAreaField
                ref={bioRef}
                label="Bio (optional)"
                name="bio"
                rows={4}
                placeholder="What are you studying? What can you help with?"
                hint="Don't include your phone number or other contact details. They stay private until you choose to share them in an exchange."
                aside={<Counter id="bio-count" length={bio.trim().length} limit={BIO_LIMIT} />}
                value={bio}
                onChange={(e) => {
                  setBio(e.target.value)
                  if (save.kind === 'saved') setSave({ kind: 'idle' })
                }}
                error={fieldErrors.bio}
              />
              {campuses.state.status === 'ready' && campuses.state.data.items.length > 0 && (
                <ChoiceGroup
                  legend="Campus (optional)"
                  hint="Where you usually are. Offers from your campus show up a little higher in your suggestions. When you and another student pick the same campus, suggestions between you say so."
                  name="campus"
                  choices={[
                    ...campuses.state.data.items.map((campus) => ({ value: campus.id, label: campus.name })),
                    { value: NO_CAMPUS, label: 'Not saying' },
                  ]}
                  value={campusId}
                  onChange={(value) => {
                    setCampusId(value)
                    if (save.kind === 'saved') setSave({ kind: 'idle' })
                  }}
                  error={fieldErrors.campusId}
                />
              )}
              {campuses.state.status === 'error' && (
                <p className="small muted">
                  We couldn't load the campus list.{' '}
                  <button type="button" className="link-button" onClick={campuses.reload}>
                    Try again
                  </button>
                </p>
              )}
              <div className="form-actions">
                <button type="submit" className="button" disabled={!dirty || save.kind === 'saving'}>
                  {save.kind === 'saving' ? (
                    <>
                      <Spinner /> Saving…
                    </>
                  ) : (
                    'Save changes'
                  )}
                </button>
                <button
                  type="button"
                  className="button button--secondary"
                  onClick={resetForm}
                  disabled={!dirty || save.kind === 'saving'}
                >
                  Discard changes
                </button>
                {dirty && save.kind !== 'saving' && <span className="small muted">You have unsaved changes.</span>}
              </div>
            </form>
          </section>

          <section className="card" aria-labelledby="account-heading">
            <h2 id="account-heading">Account</h2>
            <dl className="detail-list">
              <div>
                <dt>Email</dt>
                <dd>
                  {displayEmail(profile.email)}
                  <span className="detail-list__note">
                    <Icon name="lock" size={14} /> Only you can see this
                  </span>
                </dd>
              </div>
              <div>
                <dt>Role</dt>
                <dd>
                  <span className="badge badge--info">{roleLabel(profile.role)}</span>
                </dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>
                  <span className={`badge badge--${profile.accountStatus === 'active' ? 'success' : 'danger'}`}>
                    {statusLabel(profile.accountStatus)}
                  </span>
                </dd>
              </div>
              <div>
                <dt>Member since</dt>
                <dd>{formatDate(profile.createdAt)}</dd>
              </div>
            </dl>
          </section>
        </div>

        <aside className="profile-aside" aria-labelledby="preview-heading">
          <div className="card profile-preview">
            <h2 id="preview-heading" className="profile-preview__label">
              Preview: how others see you
            </h2>
            <span className="avatar avatar--lg" aria-hidden="true">
              {initials(previewName, emailName(profile.email))}
            </span>
            <p className="profile-preview__name">{previewName ?? <span className="muted">No display name yet</span>}</p>
            {bio.trim() ? (
              <p className="profile-preview__bio">{bio.trim()}</p>
            ) : (
              <p className="muted small">No bio yet.</p>
            )}
            <p className="profile-preview__note small">
              <Icon name="shield" size={16} />
              Your contact details stay private. You only share them with someone after an exchange is accepted, and
              only if you choose to.
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}
