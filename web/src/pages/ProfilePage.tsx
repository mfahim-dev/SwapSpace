import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { getCampuses } from '../api/campuses'
import { ApiError } from '../api/client'
import { updateMe, validationIssues, type MyProfile, type UpdateMyProfileInput } from '../api/me'
import {
  getProfileOptions,
  labelOf,
  type DetailField,
  type MyPhoto,
  type Option,
  type ProfileOptions,
  type Visibility,
} from '../api/profiles'
import { useAuth } from '../auth/AuthContext'
import { RequireSignedIn } from '../auth/RequireSignedIn'
import { ChoiceGroup } from '../components/ui/ChoiceGroup'
import { Alert, Spinner } from '../components/ui/Feedback'
import { TextAreaField, TextField } from '../components/ui/FormFields'
import { Icon, type IconName } from '../components/ui/Icon'
import { SelectMenu } from '../components/ui/SelectMenu'
import { displayEmail, emailName } from '../lib/displayEmail'
import { formatDate, roleLabel, statusLabel } from '../lib/format'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { useLoader } from '../lib/useLoader'
import { EmailSettingsCard } from '../components/profile/EmailSettingsCard'
import { PhotoCard } from '../components/profile/PhotoCard'
import { Avatar } from '../components/ui/Avatar'

// Shown as guidance only. The API enforces the real limits and its messages are shown as-is.
const NAME_LIMIT = 50
const BIO_LIMIT = 300
const HEADLINE_LIMIT = 80
const PROGRAMME_LIMIT = 80 // until /profile-options arrives

export function ProfilePage() {
  useDocumentTitle('Your profile')
  return <RequireSignedIn>{(profile) => <ProfileEditor profile={profile} />}</RequireSignedIn>
}

// The form's own copy of the profile ('' = nothing chosen).
interface Values {
  displayName: string
  headline: string
  bio: string
  campusId: string
  programme: string
  semester: string
  languages: string[]
  gender: string
  visibility: Record<DetailField, Visibility>
}

type FieldKey = Exclude<keyof Values, 'visibility'> | `visibility.${DetailField}`
type FieldErrors = Partial<Record<FieldKey, string>>

// Used only until the API's answer arrives (GET /me always sends the real values).
const FALLBACK_VISIBILITY: Record<DetailField, Visibility> = {
  programme: 'everyone',
  semester: 'everyone',
  languages: 'everyone',
  gender: 'only_me',
}

function valuesOf(p: MyProfile): Values {
  return {
    displayName: p.displayName ?? '',
    headline: p.headline ?? '',
    bio: p.bio ?? '',
    campusId: p.campus?.id ?? '',
    programme: p.programme ?? '',
    semester: p.semester ?? '',
    languages: p.languages ?? [],
    gender: p.gender ?? '',
    visibility: p.visibility ?? FALLBACK_VISIBILITY,
  }
}

// Only what actually changed (PATCH semantics). '' clears an optional detail (null).
function changesBetween(values: Values, saved: Values): UpdateMyProfileInput {
  const changes: UpdateMyProfileInput = {}
  const orNull = (v: string) => v || null
  if (values.displayName !== saved.displayName) changes.displayName = values.displayName
  if (values.headline !== saved.headline) changes.headline = orNull(values.headline)
  if (values.bio !== saved.bio) changes.bio = values.bio
  // Campus is required for a complete profile: it can be changed, not cleared.
  if (values.campusId && values.campusId !== saved.campusId) changes.campusId = values.campusId
  if (values.programme.trim() !== saved.programme) changes.programme = orNull(values.programme.trim())
  if (values.semester !== saved.semester) changes.semester = orNull(values.semester)
  if (values.languages.join() !== saved.languages.join()) changes.languages = values.languages
  if (values.gender !== saved.gender) changes.gender = orNull(values.gender)
  const visibility: Partial<Record<DetailField, Visibility>> = {}
  for (const field of Object.keys(values.visibility) as DetailField[]) {
    if (values.visibility[field] !== saved.visibility[field]) visibility[field] = values.visibility[field]
  }
  if (Object.keys(visibility).length > 0) changes.visibility = visibility
  return changes
}

// Before GET /me has a photo part (or when storage isn't set up): nothing to show.
const NO_PHOTO: MyPhoto = { url: null, visibility: 'partners', pending: null, decision: null, configured: false }

const DETAILS: DetailField[] = ['programme', 'semester', 'languages', 'gender']

function hasDetail(values: Values, field: DetailField): boolean {
  if (field === 'languages') return values.languages.length > 0
  return Boolean(values[field])
}

// The one setting shown for all four details: what the FILLED-IN ones share (an empty
// detail shows nobody anything, so its setting doesn't matter). null = they differ.
function sharedVisibility(values: Values): Visibility | null {
  const filled = DETAILS.filter((f) => hasDetail(values, f))
  const used = new Set((filled.length > 0 ? filled : DETAILS.slice(0, 1)).map((f) => values.visibility[f]))
  return used.size === 1 ? [...used][0]! : null
}

type SaveState = { kind: 'idle' } | { kind: 'saving' } | { kind: 'saved' } | { kind: 'error'; message: string }

function Counter({ length, limit, id }: { length: number; limit: number; id: string }) {
  const over = length > limit
  return (
    <span id={id} className={`small ${over ? 'error-text' : 'muted'}`} aria-live={over ? 'polite' : 'off'}>
      {length}/{limit}
      {over && (
        <>
          {' '}
          <span className="visually-hidden">characters, too long</span>
        </>
      )}
    </span>
  )
}

// "Who can see these details": ONE small pill menu for all four details (the photo has its
// own). Choices, labels and their meaning come from the API; only the icon is picked here.
const VISIBILITY_ICONS: Record<Visibility, IconName> = { everyone: 'users', partners: 'swap', only_me: 'lock' }

function VisibilitySelect({
  label,
  options,
  value,
  onChange,
  error,
}: {
  label: string
  options: ProfileOptions
  value: Visibility | null // null = the details don't all share one setting yet
  onChange: (value: Visibility) => void
  error?: string
}) {
  return (
    <SelectMenu
      compact
      label={label}
      placeholder="Mixed: choose one"
      options={options.visibilities.map((v) => ({ value: v.value, label: v.label, description: v.description }))}
      value={value ?? ''}
      valueIcon={value ? VISIBILITY_ICONS[value] : 'users'}
      onChange={(v) => onChange(v as Visibility)}
      error={error}
    />
  )
}

// Languages: an "Add a language" menu, and the chosen ones as small tags with a remove
// button (instead of a wall of 11 chips). Kept in the API's list order.
function LanguagePicker({
  options,
  max,
  value,
  onChange,
  error,
}: {
  options: Option[]
  max: number
  value: string[]
  onChange: (value: string[]) => void
  error?: string
}) {
  const left = options.filter((o) => !value.includes(o.value))
  const full = value.length >= max
  const add = (code: string) => onChange(options.map((o) => o.value).filter((v) => v === code || value.includes(v)))
  return (
    <div className="language-picker">
      <SelectMenu
        label="Languages"
        name="languages"
        placeholder={full ? `Up to ${max} languages` : 'Add a language'}
        options={full ? [] : left}
        value=""
        onChange={add}
        error={error}
      />
      {value.length > 0 && (
        <ul className="language-picker__tags" aria-label="Your languages">
          {value.map((code) => {
            const label = labelOf(options, code) ?? code
            return (
              <li key={code} className="tag language-picker__tag">
                {label}
                <button
                  type="button"
                  className="language-picker__remove"
                  aria-label={`Remove ${label}`}
                  onClick={() => onChange(value.filter((v) => v !== code))}
                >
                  <Icon name="x" size={14} />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

// "From your registration number: Semester 6 · Use it"
function Suggestion({
  children,
  onUse,
  source = 'registration',
}: {
  children: ReactNode
  onUse: () => void
  source?: 'registration' | 'classmates'
}) {
  return (
    // One sentence that wraps like text: "Suggested from your registration number: Use Semester 6"
    <p className="suggestion-hint small">
      <span className="muted">
        {source === 'classmates'
          ? 'What classmates with your registration code wrote:'
          : 'Suggested from your registration number:'}
      </span>{' '}
      <button type="button" className="link-button" onClick={onUse}>
        Use {children}
      </button>
    </p>
  )
}

function ProfileEditor({ profile }: { profile: MyProfile }) {
  const { setProfile } = useAuth()
  // The last version we know is saved. "Unsaved changes" compares against this.
  const [saved, setSaved] = useState(profile)
  // The photo card saves on its own (upload, remove, who sees it), outside the form below.
  const [photo, setPhoto] = useState<MyPhoto>(profile.photo ?? NO_PHOTO)
  const [values, setValues] = useState(() => valuesOf(profile))
  // Lists and labels come from the API (public, cached for 5 minutes), never hard-coded.
  const campuses = useLoader('campuses', getCampuses)
  const options = useLoader('profile-options', getProfileOptions)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [save, setSave] = useState<SaveState>({ kind: 'idle' })
  const nameRef = useRef<HTMLInputElement>(null)
  const headlineRef = useRef<HTMLInputElement>(null)
  const programmeRef = useRef<HTMLInputElement>(null)
  const bioRef = useRef<HTMLTextAreaElement>(null)

  const savedValues = valuesOf(saved)
  const changes = changesBetween(values, savedValues)
  const dirty = Object.keys(changes).length > 0

  // Warn before closing the tab with unsaved edits (user control, error prevention).
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  function set<K extends keyof Values>(key: K, value: Values[K]) {
    setValues((v) => ({ ...v, [key]: value }))
    if (save.kind === 'saved') setSave({ kind: 'idle' })
  }

  // One choice for all four details (the API still stores one per detail).
  function setAllVisibility(value: Visibility) {
    set('visibility', { programme: value, semester: value, languages: value, gender: value })
  }

  // Filling in a detail puts it under the shared setting, so it never shows to more (or
  // fewer) people than the menu says.
  function setDetail<K extends DetailField>(key: K, value: Values[K]) {
    const field: DetailField = key
    const shared = sharedVisibility(values)
    setValues((v) => ({
      ...v,
      [key]: value,
      visibility: shared ? { ...v.visibility, [field]: shared } : v.visibility,
    }))
    if (save.kind === 'saved') setSave({ kind: 'idle' })
  }

  function resetForm() {
    setValues(savedValues)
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
      setValues(valuesOf(updated))
      setSave({ kind: 'saved' })
    } catch (err) {
      if (err instanceof ApiError && err.code === 'VALIDATION_ERROR') {
        // Put each of the API's messages next to its field ("languages.0" -> languages).
        const errors: FieldErrors = {}
        const other: string[] = []
        const known = new Set<string>([
          ...Object.keys(values),
          ...Object.keys(values.visibility).map((f) => `visibility.${f}`),
        ])
        for (const issue of validationIssues(err.details)) {
          const field = issue.field?.startsWith('visibility.') ? issue.field : issue.field?.split('.')[0]
          if (field && known.has(field) && field !== 'visibility') errors[field as FieldKey] ??= issue.message
          else other.push(issue.message)
        }
        setFieldErrors(errors)
        setSave(other.length > 0 ? { kind: 'error', message: other.join(' ') } : { kind: 'idle' })
        if (errors.displayName) nameRef.current?.focus()
        else if (errors.headline) headlineRef.current?.focus()
        else if (errors.bio) bioRef.current?.focus()
        else if (errors.programme) programmeRef.current?.focus()
        return
      }
      const message = err instanceof ApiError ? err.message : 'Something went wrong. Please try again.'
      setSave({ kind: 'error', message })
    }
  }

  const opts = options.state.status === 'ready' ? options.state.data : null
  const suggested = saved.suggested
  const loadProblem = options.state.status === 'error'

  return (
    <div className="container page">
      <div className="page-header page-header--with-action">
        <div>
          <h1>Your profile</h1>
          <p className="muted">This is how other students will recognise you on listings and exchanges.</p>
        </div>
        {saved.displayName && (
          <Link to={`/people/${saved.id}`} className="button button--secondary">
            <Icon name="user" size={18} /> View your public profile
          </Link>
        )}
      </div>

      <div className="profile-layout">
        <div className="profile-main">
          <PhotoCard
            profile={saved}
            photo={photo}
            options={opts?.photo ?? null}
            visibilities={opts?.photoVisibilities ?? []}
            onPhotoChange={(next) => {
              setPhoto(next)
              const updated = { ...saved, photo: next }
              setSaved(updated)
              setProfile(updated) // the header avatar follows
            }}
            onProfileChange={(updated) => {
              setSaved(updated)
              setProfile(updated)
              if (updated.photo) setPhoto(updated.photo)
            }}
          />

          <form className="profile-form" onSubmit={(e) => void handleSubmit(e)} noValidate>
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

            <section className="card form" aria-labelledby="about-heading">
              <div>
                <h2 id="about-heading" className="detail-section-title">
                  <Icon name="user" size={20} /> About you
                </h2>
                <p className="muted small section-intro">Everyone on campus sees this part.</p>
              </div>
              <TextField
                ref={nameRef}
                label="Display name"
                name="displayName"
                autoComplete="nickname"
                placeholder="e.g. Sara K."
                hint="2–50 characters. Letters, numbers, spaces and . ' - _"
                aside={<Counter id="name-count" length={values.displayName.trim().length} limit={NAME_LIMIT} />}
                value={values.displayName}
                onChange={(e) => set('displayName', e.target.value)}
                error={fieldErrors.displayName}
              />
              <TextField
                ref={headlineRef}
                label="Headline (optional)"
                name="headline"
                placeholder="e.g. BS CS · happy to help with Python and databases"
                hint="One line under your name, like on a CV."
                aside={
                  <Counter
                    id="headline-count"
                    length={values.headline.trim().length}
                    limit={opts?.limits.headlineMax ?? HEADLINE_LIMIT}
                  />
                }
                value={values.headline}
                onChange={(e) => set('headline', e.target.value)}
                error={fieldErrors.headline}
              />
              <TextAreaField
                ref={bioRef}
                label="Bio (optional)"
                name="bio"
                rows={4}
                placeholder="What are you studying? What can you help with?"
                hint="Don't include your phone number or other contact details. They stay private until you choose to share them in an exchange."
                aside={
                  <Counter id="bio-count" length={values.bio.trim().length} limit={opts?.limits.bioMax ?? BIO_LIMIT} />
                }
                value={values.bio}
                onChange={(e) => set('bio', e.target.value)}
                error={fieldErrors.bio}
              />
              {campuses.state.status === 'ready' && campuses.state.data.items.length > 0 && (
                <ChoiceGroup
                  legend="Campus"
                  hint="Needed before you post or request. Offers from your campus show up a little higher in your suggestions, and when you and another student are on the same campus, suggestions between you say so."
                  name="campus"
                  choices={campuses.state.data.items.map((campus) => ({ value: campus.id, label: campus.name }))}
                  value={values.campusId}
                  onChange={(value) => set('campusId', value)}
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
            </section>

            <section className="card form" aria-labelledby="study-heading">
              <div className="section-head">
                <div>
                  <h2 id="study-heading" className="detail-section-title">
                    <Icon name="book" size={20} /> Study and languages
                  </h2>
                  <p className="muted small section-intro">
                    All optional. One setting covers all four; your photo has its own.
                  </p>
                </div>
                {opts && (
                  <VisibilitySelect
                    label="Who can see these details"
                    options={opts}
                    value={sharedVisibility(values)}
                    onChange={setAllVisibility}
                    error={
                      fieldErrors['visibility.programme'] ??
                      fieldErrors['visibility.semester'] ??
                      fieldErrors['visibility.languages'] ??
                      fieldErrors['visibility.gender']
                    }
                  />
                )}
              </div>

              {loadProblem && (
                <p className="small muted">
                  We couldn't load these choices.{' '}
                  <button
                    type="button"
                    className="link-button"
                    onClick={() => {
                      options.reload()
                    }}
                  >
                    Try again
                  </button>
                </p>
              )}
              {!opts && !loadProblem && (
                <p className="loading-inline small" role="status">
                  <Spinner /> Loading…
                </p>
              )}

              {opts && (
                <div className="details-grid">
                  <div className="detail-field">
                    {/* Typed, not picked: there is no list for admins to keep up to date. */}
                    <TextField
                      ref={programmeRef}
                      label="Programme"
                      name="programme"
                      placeholder="e.g. BS Computer Science"
                      hint="Leave it empty if you'd rather not say."
                      maxLength={opts.limits.programmeMax ?? PROGRAMME_LIMIT}
                      value={values.programme}
                      onChange={(e) => setDetail('programme', e.target.value)}
                      error={fieldErrors.programme}
                    />
                    {suggested?.programme && !values.programme.trim() && (
                      <Suggestion source="classmates" onUse={() => setDetail('programme', suggested.programme!)}>
                        {suggested.programme}
                      </Suggestion>
                    )}
                  </div>

                  <div className="detail-field">
                    <SelectMenu
                      label="Current semester"
                      name="semester"
                      placeholder="Choose your semester"
                      options={[
                        ...opts.semesters,
                        ...(values.semester ? [{ value: '', label: 'Prefer not to say' }] : []),
                      ]}
                      value={values.semester}
                      onChange={(v) => setDetail('semester', v)}
                      error={fieldErrors.semester}
                    />
                    {suggested?.semester && !values.semester && (
                      <Suggestion onUse={() => setDetail('semester', suggested.semester!)}>
                        {labelOf(opts.semesters, suggested.semester)}
                      </Suggestion>
                    )}
                  </div>

                  <div className="detail-field">
                    <LanguagePicker
                      options={opts.languages}
                      max={opts.limits.languagesMax}
                      value={values.languages}
                      onChange={(v) => setDetail('languages', v)}
                      error={fieldErrors.languages}
                    />
                  </div>

                  <div className="detail-field">
                    <SelectMenu
                      label="Gender"
                      name="gender"
                      placeholder="Prefer not to say"
                      options={[...opts.genders, { value: '', label: 'Prefer not to say' }]}
                      value={values.gender}
                      onChange={(v) => setDetail('gender', v)}
                      error={fieldErrors.gender}
                    />
                  </div>
                </div>
              )}
            </section>

            <div className="form-actions profile-form__actions">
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

          <EmailSettingsCard
            enabled={saved.emailNotifications ?? true}
            onSaved={(updated) => {
              setSaved(updated)
              setProfile(updated)
            }}
          />

          <section className="card" aria-labelledby="account-heading">
            <h2 id="account-heading" className="detail-section-title">
              <Icon name="lock" size={20} /> Account
            </h2>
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
            <div className="profile-delete">
              <p className="small muted">
                Leaving SwapSpace? You can delete your account and personal details, with a week to change your mind.
              </p>
              <Link to="/profile/delete" className="button button--secondary button--sm button--danger-text">
                Delete account…
              </Link>
            </div>
          </section>
        </div>

        <ProfilePreview
          email={profile.email}
          // Everyone sees the photo only when it's approved AND shared with everyone.
          photoUrl={photo.visibility === 'everyone' ? photo.url : null}
          values={values}
          options={opts}
          campusName={
            campuses.state.status === 'ready'
              ? (campuses.state.data.items.find((c) => c.id === values.campusId)?.name ?? null)
              : (saved.campus?.name ?? null)
          }
        />
      </div>
    </div>
  )
}

// What EVERY student sees (details shared only with partners or kept private are left out).
function ProfilePreview({
  email,
  photoUrl,
  values,
  options,
  campusName,
}: {
  email: string
  photoUrl: string | null
  values: Values
  options: ProfileOptions | null
  campusName: string | null
}) {
  const name = values.displayName.trim() || null
  const isPublic = (field: DetailField) => values.visibility[field] === 'everyone'
  const programme = isPublic('programme') ? values.programme.trim() || null : null
  const semester = options && isPublic('semester') ? labelOf(options.semesters, values.semester) : null
  const languages =
    options && isPublic('languages') ? values.languages.map((l) => labelOf(options.languages, l)).filter(Boolean) : []
  const facts = [campusName, programme, semester].filter(Boolean)

  return (
    <aside className="profile-aside" aria-labelledby="preview-heading">
      <div className="card profile-preview">
        <h2 id="preview-heading" className="profile-preview__label">
          Preview: how others see you
        </h2>
        <Avatar name={name} fallback={emailName(email)} photoUrl={photoUrl} size="lg" />
        <p className="profile-preview__name">{name ?? <span className="muted">No display name yet</span>}</p>
        {values.headline.trim() && <p className="profile-preview__headline">{values.headline.trim()}</p>}
        {facts.length > 0 && <p className="small muted profile-preview__facts">{facts.join(' · ')}</p>}
        {languages.length > 0 && <p className="small profile-preview__facts">Speaks {languages.join(', ')}</p>}
        {values.bio.trim() ? (
          <p className="profile-preview__bio">{values.bio.trim()}</p>
        ) : (
          <p className="muted small">No bio yet.</p>
        )}
        <p className="profile-preview__note small">
          <Icon name="shield" size={16} />
          Your contact details stay private. You only share them with someone after an exchange is accepted, and only if
          you choose to. Details for exchange partners or only you aren't shown here.
        </p>
      </div>
    </aside>
  )
}
