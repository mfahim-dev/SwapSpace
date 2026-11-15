import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ApiError } from '../../api/client'
import { decidePhoto, listPhotos, type AdminPhoto, type PhotoDecision } from '../../api/photoReview'
import { getProfileOptions, labelOf, type Option, type ProfileOptions } from '../../api/profiles'
import { ReasonNoteFields } from '../../components/admin/ReasonNoteFields'
import { ModerationHeader } from '../../components/moderation/ModerationHeader'
import { RequireStaff } from '../../components/moderation/RequireStaff'
import { Avatar } from '../../components/ui/Avatar'
import { Spinner } from '../../components/ui/Feedback'
import { FormDialog } from '../../components/ui/FormDialog'
import { Icon } from '../../components/ui/Icon'
import { Pagination } from '../../components/ui/Pagination'
import { Segmented } from '../../components/ui/Segmented'
import { EmptyState, ErrorState } from '../../components/ui/StateMessage'
import { displayEmail } from '../../lib/displayEmail'
import { errorMessage } from '../../lib/errorMessage'
import { fieldErrorsOf } from '../../lib/fieldErrors'
import { formatDate } from '../../lib/format'
import { useDocumentTitle } from '../../lib/useDocumentTitle'
import { useLoader } from '../../lib/useLoader'

// MOD-04 Profile photos (docs/profile-photo.md §1): nobody sees a new photo until a staff
// member approves it here. Approved photos can be removed later (e.g. after a report).
// Nobody decides about their own photo (the API says so in viewerCan / blockedBecause).

const STATUSES = [
  { value: 'pending', label: 'Waiting' },
  { value: 'approved', label: 'Approved' },
] as const
type Status = (typeof STATUSES)[number]['value']

type Outcome = { tone: 'success' | 'info'; text: string }

export function PhotosPage() {
  useDocumentTitle('Photos · Moderation')
  return <RequireStaff>{() => <OptionsGate />}</RequireStaff>
}

// The rules, reasons and "do photos wait for review?" come from /profile-options first.
function OptionsGate() {
  const options = useLoader('profile-options', getProfileOptions)
  if (options.state.status === 'error') {
    return (
      <div className="container page">
        <ErrorState title="We couldn't load the photo rules" error={options.state.error} onRetry={options.reload} />
      </div>
    )
  }
  if (options.state.status !== 'ready') {
    return (
      <div className="container page">
        <p className="loading-inline" role="status">
          <Spinner /> Loading…
        </p>
      </div>
    )
  }
  return <PhotoQueue options={options.state.data} />
}

function hrefFor(status: Status, page: number, user: string | null) {
  const params = new URLSearchParams()
  if (status !== 'pending') params.set('status', status)
  if (user) params.set('user', user)
  if (page > 1) params.set('page', String(page))
  const qs = params.toString()
  return `/moderation/photos${qs ? `?${qs}` : ''}`
}

const nameOf = (photo: AdminPhoto) => photo.person.displayName ?? displayEmail(photo.person.email)

function PhotoQueue({ options }: { options: ProfileOptions }) {
  const [params] = useSearchParams()
  // Without review (the pilot), photos are live at once: there is no waiting list, only the
  // photos students use, which staff can remove if one breaks the rules.
  const reviewOn = options.photo?.reviewRequired ?? false
  const status: Status = reviewOn
    ? (STATUSES.find((s) => s.value === params.get('status'))?.value ?? 'pending')
    : 'approved'
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1)
  // ?user= comes from a person's report case: "their photo".
  const user = params.get('user')
  const { state, previousData, reload } = useLoader(`photos:${status}:${user ?? ''}:${page}`, () =>
    listPhotos({ status, page, userId: user ?? undefined }),
  )
  const reasons = options.photo?.rejectReasons ?? []
  const visibilities = options.photoVisibilities
  const data = state.status === 'ready' ? state.data : previousData

  const [deciding, setDeciding] = useState<{ photo: AdminPhoto; decision: 'reject' | 'remove' } | null>(null)
  const [formKey, setFormKey] = useState(0)
  const [approving, setApproving] = useState<string | null>(null)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const outcomeRef = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (outcome) outcomeRef.current?.focus()
  }, [outcome])

  function finish(result: Outcome) {
    setDeciding(null)
    setOutcome(result)
    reload() // the handled photo leaves the list; the old list stays visible while it loads
  }

  async function approve(photo: AdminPhoto) {
    setApproving(photo.id)
    try {
      await decidePhoto(photo.id, 'approve')
      finish({ tone: 'success', text: `Approved. ${nameOf(photo)}’s photo now replaces their initials.` })
    } catch (err) {
      finish({ tone: 'info', text: errorMessage(err) }) // e.g. another moderator was faster
    } finally {
      setApproving(null)
    }
  }

  return (
    <div className="container page">
      <ModerationHeader
        intro={
          reviewOn
            ? 'New profile photos wait here until a staff member checks them against the photo rules. Every decision is recorded with your name.'
            : 'Photos students use on their profiles, newest first. They go live at once; remove one that breaks the photo rules (usually after a report). Every removal is recorded with your name.'
        }
      />

      <div className="list-toolbar">
        {reviewOn && (
          <Segmented
            label="Photo status"
            items={STATUSES.map((s) => ({
              label: s.label,
              to: hrefFor(s.value, 1, user),
              current: s.value === status,
            }))}
          />
        )}
        {user && (
          <Link to={hrefFor(status, 1, null)} className="small">
            Show everyone’s photos
          </Link>
        )}
      </div>

      {options.photo && (
        <details className="photo-rules-box">
          <summary>The photo rules students agreed to</summary>
          <ul className="photo-rules">
            {options.photo.rules.map((rule) => (
              <li key={rule}>
                <Icon name="check" size={16} /> {rule}
              </li>
            ))}
          </ul>
        </details>
      )}

      {outcome && (
        <p
          ref={outcomeRef}
          tabIndex={-1}
          role="status"
          className={`status-line status-line--${outcome.tone} report-outcome`}
        >
          <Icon name={outcome.tone === 'success' ? 'checkCircle' : 'info'} size={18} />
          <span>{outcome.text}</span>
        </p>
      )}

      {state.status === 'loading' && !data && (
        <p className="loading-inline" role="status">
          <Spinner /> Loading photos…
        </p>
      )}
      {state.status === 'error' && (
        <ErrorState title="We couldn't load the photos" error={state.error} onRetry={reload} />
      )}

      {data && state.status !== 'error' && (
        <div
          aria-busy={state.status === 'loading'}
          className={state.status === 'loading' ? 'is-refreshing' : undefined}
        >
          {data.items.length === 0 ? (
            <EmptyState
              icon={status === 'pending' ? 'checkCircle' : 'user'}
              title={
                data.total > 0
                  ? 'Nothing on this page'
                  : status === 'pending'
                    ? 'No photos waiting'
                    : reviewOn
                      ? 'No approved photos'
                      : 'No profile photos yet'
              }
            >
              {status === 'pending' && data.total === 0 ? 'When a student adds a photo, it appears here.' : undefined}
            </EmptyState>
          ) : (
            <>
              <p className="small muted results-count" role="status">
                {data.total} {data.total === 1 ? 'photo' : 'photos'}
              </p>
              <ul className="photo-review-list">
                {data.items.map((photo) => (
                  <li key={photo.id}>
                    <PhotoReviewCard
                      photo={photo}
                      seenBy={labelOf(visibilities, photo.visibility)}
                      approving={approving === photo.id}
                      onApprove={() => void approve(photo)}
                      onDecide={(decision) => {
                        setFormKey((k) => k + 1)
                        setDeciding({ photo, decision })
                      }}
                    />
                  </li>
                ))}
              </ul>
              <Pagination page={data.page} totalPages={data.totalPages} hrefFor={(p) => hrefFor(status, p, user)} />
            </>
          )}
        </div>
      )}

      <DecideDialog
        key={formKey}
        deciding={deciding}
        reasons={reasons}
        onClose={() => setDeciding(null)}
        onDone={(photo, decision) =>
          finish({
            tone: 'success',
            text:
              decision === 'reject'
                ? `Not approved. ${nameOf(photo)} sees the reason and can upload another photo.`
                : `Removed. ${nameOf(photo)} sees the reason; others see their initials.`,
          })
        }
        onConflict={(message) => finish({ tone: 'info', text: message })}
      />
    </div>
  )
}

interface PhotoReviewCardProps {
  photo: AdminPhoto
  seenBy: string | null
  approving: boolean
  onApprove: () => void
  onDecide: (decision: 'reject' | 'remove') => void
}

function PhotoReviewCard({ photo, seenBy, approving, onApprove, onDecide }: PhotoReviewCardProps) {
  const name = nameOf(photo)
  return (
    <article className="card photo-review">
      <div className="photo-review__image">
        {photo.url ? (
          <img src={photo.url} alt={`Profile photo sent by ${name}`} />
        ) : (
          <Avatar name={photo.person.displayName} size="xl" />
        )}
      </div>
      <div className="photo-review__body">
        <h2 className="case-row__title">
          <Link to={`/people/${photo.person.id}`} className="title-link">
            {name}
          </Link>
        </h2>
        <p className="small muted">
          {displayEmail(photo.person.email)} · Sent {formatDate(photo.submittedAt)}
          {seenBy && ` · Seen by: ${seenBy}`}
        </p>

        {photo.viewerCan.approve || photo.viewerCan.reject ? (
          <div className="appeal-card__actions">
            <button type="button" className="button" onClick={onApprove} disabled={approving}>
              {approving ? (
                <>
                  <Spinner /> Approving…
                </>
              ) : (
                <>
                  <Icon name="check" size={18} /> Approve
                </>
              )}
            </button>
            <button type="button" className="button button--secondary" onClick={() => onDecide('reject')}>
              Don’t approve
            </button>
          </div>
        ) : photo.viewerCan.remove ? (
          <div className="appeal-card__actions">
            <button type="button" className="button button--secondary" onClick={() => onDecide('remove')}>
              Remove photo
            </button>
          </div>
        ) : (
          photo.blockedBecause && <p className="small muted">{photo.blockedBecause}</p>
        )}
      </div>
    </article>
  )
}

interface DecideDialogProps {
  deciding: { photo: AdminPhoto; decision: 'reject' | 'remove' } | null
  reasons: Option[]
  onClose: () => void
  onDone: (photo: AdminPhoto, decision: PhotoDecision) => void
  onConflict: (message: string) => void
}

// "Don't approve" needs a reason (the student sees its label; the note is optional).
// "Remove" takes down a live photo, a decision about a person: reason AND note.
function DecideDialog({ deciding, reasons, onClose, onDone, onConflict }: DecideDialogProps) {
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<{ reason?: string; note?: string }>({})
  const [sendError, setSendError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const photo = deciding?.photo
  const removing = deciding?.decision === 'remove'
  const name = photo ? nameOf(photo) : ''

  async function submit() {
    if (!deciding || !photo) return
    const trimmed = note.trim()
    const next: typeof errors = {}
    if (!reason) next.reason = 'Choose a reason'
    if (removing && !trimmed) next.note = 'Add an internal note: what you checked and why'
    setErrors(next)
    if (next.reason || next.note) return

    setBusy(true)
    setSendError(null)
    try {
      await decidePhoto(photo.id, deciding.decision, { reason, ...(trimmed ? { note: trimmed } : {}) })
      onDone(photo, deciding.decision)
    } catch (err) {
      if (err instanceof ApiError && (err.status === 409 || err.status === 403)) {
        onConflict(err.message)
        return
      }
      const fields = fieldErrorsOf(err, ['reason', 'note'] as const)
      if (fields) setErrors(fields)
      else setSendError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <FormDialog
      open={photo !== undefined}
      title={removing ? `Remove ${name}’s photo?` : `Don’t approve ${name}’s photo?`}
      description={
        <p>
          {removing
            ? `It disappears everywhere at once and is deleted. ${name} sees the reason you choose, never your note.`
            : `The photo is deleted and nobody else ever sees it. ${name} sees the reason and can upload another one.`}
        </p>
      }
      submitLabel={removing ? 'Remove photo' : 'Don’t approve'}
      busyLabel="Saving…"
      tone={removing ? 'danger' : 'default'}
      busy={busy}
      error={sendError}
      onSubmit={() => void submit()}
      onClose={onClose}
    >
      <ReasonNoteFields
        legend="Which rule does it break?"
        reasons={reasons.map((r) => ({ code: r.value, label: r.label }))}
        reason={reason}
        onReason={(code) => {
          setReason(code)
          setErrors((e) => ({ ...e, reason: undefined }))
        }}
        note={note}
        onNote={(value) => {
          setNote(value)
          if (errors.note) setErrors((e) => ({ ...e, note: undefined }))
        }}
        noteHint={removing ? `Staff only. ${name} never sees it.` : `Optional, staff only. ${name} never sees it.`}
        noteMax={500}
        errors={errors}
      />
    </FormDialog>
  )
}
