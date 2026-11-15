import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { decideAppeal, listAppeals, type AppealOutcome, type AppealRow } from '../../api/appeals'
import { ApiError } from '../../api/client'
import type { ReportOptions } from '../../api/reports'
import { ReasonNoteFields } from '../../components/admin/ReasonNoteFields'
import { ModerationHeader } from '../../components/moderation/ModerationHeader'
import { RequireStaff } from '../../components/moderation/RequireStaff'
import { TARGET_WORDS } from '../../components/moderation/moderationDisplay'
import { Spinner } from '../../components/ui/Feedback'
import { FormDialog } from '../../components/ui/FormDialog'
import { Icon } from '../../components/ui/Icon'
import { Pagination } from '../../components/ui/Pagination'
import { Segmented } from '../../components/ui/Segmented'
import { EmptyState, ErrorState } from '../../components/ui/StateMessage'
import { errorMessage } from '../../lib/errorMessage'
import { fieldErrorsOf } from '../../lib/fieldErrors'
import { formatDate } from '../../lib/format'
import { useDocumentTitle } from '../../lib/useDocumentTitle'
import { useLoader } from '../../lib/useLoader'
import { ModerationOptionsGate } from './ModerationPage'

// MOD-03 Appeals (docs/moderation.md §4a): owners of hidden posts asking for a review. A
// different staff member than the one who hid it decides (the API says who may, viewerCan).
// Overturning puts the post back; upholding keeps it hidden with a reason the owner sees.

const STATUSES = [
  { value: 'pending', label: 'Waiting' },
  { value: 'decided', label: 'Decided' },
] as const
type Status = (typeof STATUSES)[number]['value']

type Outcome = { tone: 'success' | 'info'; text: string }

export function AppealsPage() {
  useDocumentTitle('Appeals · Moderation')
  return (
    <RequireStaff>
      {() => <ModerationOptionsGate>{(options) => <AppealsQueue options={options} />}</ModerationOptionsGate>}
    </RequireStaff>
  )
}

function hrefFor(status: Status, page: number) {
  const params = new URLSearchParams()
  if (status !== 'pending') params.set('status', status)
  if (page > 1) params.set('page', String(page))
  const qs = params.toString()
  return `/moderation/appeals${qs ? `?${qs}` : ''}`
}

function AppealsQueue({ options }: { options: ReportOptions }) {
  const [params] = useSearchParams()
  const status: Status = STATUSES.find((s) => s.value === params.get('status'))?.value ?? 'pending'
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1)
  const { state, previousData, reload } = useLoader(`appeals:${status}:${page}`, () => listAppeals({ status, page }))
  const data = state.status === 'ready' ? state.data : previousData

  const [deciding, setDeciding] = useState<{ appeal: AppealRow; outcome: AppealOutcome } | null>(null)
  const [formKey, setFormKey] = useState(0) // a new key = an empty form each time it opens
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const outcomeRef = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (outcome) outcomeRef.current?.focus()
  }, [outcome])

  function finish(result: Outcome) {
    setDeciding(null)
    setOutcome(result)
    reload() // the decided appeal leaves "Waiting"; the old list stays visible while it loads
  }

  return (
    <div className="container page">
      <ModerationHeader intro="Owners of hidden posts asking for a review. Nobody reviews their own decision, and every decision is recorded with your name." />

      <div className="list-toolbar">
        <Segmented
          label="Appeal status"
          items={STATUSES.map((s) => ({ label: s.label, to: hrefFor(s.value, 1), current: s.value === status }))}
        />
      </div>

      {outcome && (
        <p ref={outcomeRef} tabIndex={-1} role="status" className={`status-line status-line--${outcome.tone} report-outcome`}>
          <Icon name={outcome.tone === 'success' ? 'checkCircle' : 'info'} size={18} />
          <span>{outcome.text}</span>
        </p>
      )}

      {state.status === 'loading' && !data && (
        <p className="loading-inline" role="status">
          <Spinner /> Loading appeals…
        </p>
      )}
      {state.status === 'error' && (
        <ErrorState title="We couldn't load the appeals" error={state.error} onRetry={reload} />
      )}

      {data && state.status !== 'error' && (
        <div
          aria-busy={state.status === 'loading'}
          className={state.status === 'loading' ? 'is-refreshing' : undefined}
        >
          {data.items.length === 0 ? (
            <EmptyState
              icon={status === 'pending' ? 'checkCircle' : 'list'}
              title={
                data.total > 0
                  ? 'Nothing on this page'
                  : status === 'pending'
                    ? 'No appeals waiting'
                    : 'No decided appeals'
              }
            >
              {status === 'pending' && data.total === 0
                ? 'When the owner of a hidden post asks for a review, it appears here.'
                : undefined}
            </EmptyState>
          ) : (
            <>
              <p className="small muted results-count" role="status">
                {data.total} {data.total === 1 ? 'appeal' : 'appeals'}
              </p>
              <ul className="case-list">
                {data.items.map((appeal) => (
                  <li key={appeal.id}>
                    <AppealCard
                      appeal={appeal}
                      onDecide={(o) => {
                        setFormKey((k) => k + 1)
                        setDeciding({ appeal, outcome: o })
                      }}
                    />
                  </li>
                ))}
              </ul>
              <Pagination page={data.page} totalPages={data.totalPages} hrefFor={(p) => hrefFor(status, p)} />
            </>
          )}
        </div>
      )}

      <DecideDialog
        key={formKey}
        deciding={deciding}
        options={options}
        onClose={() => setDeciding(null)}
        onDecided={(row) =>
          finish({
            tone: 'success',
            text:
              row.status === 'overturned'
                ? `Appeal decided: ${row.statusLabel}. “${row.target.title}” is visible to other students again.`
                : `Appeal decided: ${row.statusLabel}. “${row.target.title}” stays hidden, and ${ownerName(row)} sees your reason.`,
          })
        }
        onConflict={(message) => finish({ tone: 'info', text: message })}
      />
    </div>
  )
}

const ownerName = (appeal: AppealRow) => appeal.owner.displayName ?? 'The owner'

const BLOCKED_TEXT: Record<NonNullable<AppealRow['decideBlockedReason']>, string> = {
  own_decision: 'You hid this post, so another staff member has to review it.',
  own_post: 'This is about your own post, so another staff member has to review it.',
}

function statusTone(status: AppealRow['status']): string {
  return status === 'pending' ? 'warning' : status === 'overturned' ? 'success' : 'neutral'
}

function AppealCard({ appeal, onDecide }: { appeal: AppealRow; onDecide: (outcome: AppealOutcome) => void }) {
  const words = TARGET_WORDS[appeal.target.type]
  const href = appeal.target.type === 'listing' ? `/listings/${appeal.target.id}` : `/needs/${appeal.target.id}`
  return (
    <article className="card appeal-card">
      {/* Same head as the case rows: icon tile, title + facts, the status on the right. */}
      <div className="appeal-card__head">
        <span className="row-icon" aria-hidden="true">
          <Icon name={words.icon} size={22} />
        </span>
        <div className="case-row__main">
          <h2 className="case-row__title">
            <Link to={href} className="title-link">
              {appeal.target.title}
            </Link>
          </h2>
          <p className="case-row__facts">
            {words.label} · By {ownerName(appeal)} · Asked on {formatDate(appeal.createdAt)}
          </p>
        </div>
        <span className={`badge badge--${statusTone(appeal.status)} appeal-card__status`}>{appeal.statusLabel}</span>
      </div>

      <dl className="appeal-card__facts">
        <div>
          <dt>Hidden for</dt>
          <dd>
            {appeal.hide.reasonLabel ?? 'No reason recorded'} · by {appeal.hide.by.displayName ?? 'a staff member'} on{' '}
            {formatDate(appeal.hide.hiddenAt)}
          </dd>
        </div>
        {appeal.hide.note && (
          <div>
            <dt>Internal note</dt>
            <dd className="moderation-note">{appeal.hide.note}</dd>
          </div>
        )}
      </dl>

      <figure className="request-note">
        <figcaption className="small muted">{ownerName(appeal)}’s message</figcaption>
        <blockquote>{appeal.message}</blockquote>
      </figure>

      {appeal.reportId && (
        <p className="small">
          <Link to={`/moderation/reports/${appeal.reportId}`}>Open the reports and history</Link>
        </p>
      )}

      {appeal.status === 'pending' ? (
        appeal.viewerCan.decide ? (
          <div className="appeal-card__actions">
            <button type="button" className="button" onClick={() => onDecide('overturned')}>
              Restore the {appeal.target.type}
            </button>
            <button type="button" className="button button--secondary" onClick={() => onDecide('upheld')}>
              Keep it hidden
            </button>
          </div>
        ) : (
          appeal.decideBlockedReason && <p className="small muted">{BLOCKED_TEXT[appeal.decideBlockedReason]}</p>
        )
      ) : (
        <p className="small">
          <strong>{appeal.statusLabel}</strong>
          {appeal.decidedBy && ` by ${appeal.decidedBy.displayName ?? 'a staff member'}`}
          {appeal.decidedAt && ` on ${formatDate(appeal.decidedAt)}`}
          {appeal.decidedReasonLabel && `: ${appeal.decidedReasonLabel}`}
        </p>
      )}
    </article>
  )
}

interface DecideDialogProps {
  deciding: { appeal: AppealRow; outcome: AppealOutcome } | null
  options: ReportOptions
  onClose: () => void
  onDecided: (row: AppealRow) => void
  onConflict: (message: string) => void
}

// Reason (from the API's list for this outcome) + internal note + plain words about what happens.
function DecideDialog({ deciding, options, onClose, onDecided, onConflict }: DecideDialogProps) {
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<{ reason?: string; note?: string }>({})
  const [sendError, setSendError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const appeals = options.moderation?.appeals
  const noteMax = options.moderation?.limits.noteMax ?? 500
  const noteMin = options.moderation?.limits.noteMin ?? 10

  // Stays mounted while closed, so the native dialog is closed properly (FormDialog's effect).
  const appeal = deciding?.appeal
  const outcome = deciding?.outcome ?? 'upheld'
  const kind = appeal?.target.type ?? 'listing'
  const owner = appeal ? ownerName(appeal) : ''
  const overturn = outcome === 'overturned'
  const reasons = (overturn ? appeals?.overturnReasons : appeals?.upholdReasons) ?? []

  async function submit() {
    const trimmed = note.trim()
    const next: typeof errors = {}
    if (!reason) next.reason = 'Choose a reason'
    if (!trimmed) next.note = 'Add an internal note: what you checked and why'
    setErrors(next)
    if (!appeal || next.reason || next.note) return

    setBusy(true)
    setSendError(null)
    try {
      onDecided(await decideAppeal(appeal.id, { outcome, reason, note: trimmed }))
    } catch (err) {
      if (err instanceof ApiError && (err.status === 409 || err.status === 403)) {
        onConflict(err.message) // decided by someone else meanwhile, or not yours to decide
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
      open={appeal !== undefined}
      title={overturn ? `Restore “${appeal?.target.title ?? ''}”?` : `Keep “${appeal?.target.title ?? ''}” hidden?`}
      description={
        <p>
          {overturn
            ? `The ${kind} becomes visible to other students again. Requests that were cancelled when it was hidden stay cancelled. ${owner} never sees your note.`
            : `The ${kind} stays hidden. ${owner} sees the reason you choose, never your note. A review can't be appealed again.`}
        </p>
      }
      submitLabel={overturn ? `Restore the ${kind}` : 'Keep it hidden'}
      busyLabel="Saving…"
      busy={busy}
      error={sendError}
      onSubmit={() => void submit()}
      onClose={onClose}
    >
      <ReasonNoteFields
        legend={overturn ? 'Why restore it?' : 'Why does the hide stand?'}
        reasons={reasons}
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
        noteHint={`Staff only, ${noteMin}–${noteMax} characters. ${owner} never sees it.`}
        noteMax={noteMax}
        errors={errors}
      />
    </FormDialog>
  )
}
