import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { ApiError } from '../../api/client'
import { loadExchangeOptions, type ExchangeOptions } from '../../api/exchanges'
import {
  getReportCase,
  resolveReportCase,
  restorePost,
  type ReportCase,
  type ResolveAction,
  type StaffExchange,
} from '../../api/moderation'
import { loadReportOptions, type ReportOptions } from '../../api/reports'
import { eventIcon } from '../../components/exchanges/exchangeText'
import { RequireStaff } from '../../components/moderation/RequireStaff'
import { TARGET_WORDS, targetHref, targetName, targetStateBadge } from '../../components/moderation/moderationDisplay'
import { Counter } from '../../components/ui/Counter'
import { Alert, LoadingScreen, Spinner } from '../../components/ui/Feedback'
import { TextAreaField } from '../../components/ui/FormFields'
import { Icon, type IconName } from '../../components/ui/Icon'
import { EmptyState, ErrorState } from '../../components/ui/StateMessage'
import { errorMessage } from '../../lib/errorMessage'
import { formatDate } from '../../lib/format'
import { formatCampusMoment } from '../../lib/campusTime'
import { useDocumentTitle } from '../../lib/useDocumentTitle'
import { useLoader } from '../../lib/useLoader'

// MOD-02 One case: what was reported, every report on it ("Report 1, 2, 3", never who sent
// it), the exchange a person report points to, what staff did so far, and the actions the
// API allows right now (viewerCan). Every action asks for a reason and an internal note.

interface Meta {
  report: ReportOptions
  exchange: ExchangeOptions
}

const loadMeta = () =>
  Promise.all([loadReportOptions(), loadExchangeOptions()]).then(([report, exchange]) => ({ report, exchange }))

export function ReportCasePage() {
  useDocumentTitle('Report')
  return <RequireStaff>{() => <CaseLoader />}</RequireStaff>
}

function CaseLoader() {
  const { id = '' } = useParams()
  const meta = useLoader('moderation-meta', loadMeta)
  const { state, previousData, reload, setData } = useLoader(`report-case:${id}`, () => getReportCase(id))
  // While the case reloads after an action, keep showing the previous version, so the page
  // (and its "Action recorded" / "already handled" message) stays put instead of flashing.
  const kase = state.status === 'ready' ? state.data : previousData

  if (meta.state.status === 'loading' || (state.status === 'loading' && !kase)) {
    return <LoadingScreen message="Loading the case…" />
  }
  if (meta.state.status === 'error') {
    return (
      <div className="container page">
        <ErrorState title="We couldn't load the moderation area" error={meta.state.error} onRetry={meta.reload} />
      </div>
    )
  }
  if (state.status === 'error') {
    const err = state.error
    return (
      <div className="container page">
        <BackLink />
        {err instanceof ApiError && err.code === 'OWN_CASE' ? (
          <EmptyState icon="shield" title="Another staff member has to handle this">
            This case is about you or one of your own posts. Nobody decides their own case.
          </EmptyState>
        ) : err instanceof ApiError && err.status === 404 ? (
          <EmptyState icon="list" title="Report not found">
            Check the link, or go back to the queue.
          </EmptyState>
        ) : (
          <ErrorState title="We couldn't load this case" error={err} onRetry={reload} />
        )}
      </div>
    )
  }
  return <CaseView kase={kase!} meta={meta.state.data} onUpdated={setData} onStale={reload} />
}

function BackLink() {
  return (
    <Link to="/moderation" className="back-link">
      <Icon name="arrowLeft" size={16} />
      Moderation
    </Link>
  )
}

type DialogKind = ResolveAction | 'restore'

interface CaseViewProps {
  kase: ReportCase
  meta: Meta
  onUpdated: (kase: ReportCase) => void
  onStale: () => void
}

function CaseView({ kase, meta, onUpdated, onStale }: CaseViewProps) {
  const [dialog, setDialog] = useState<DialogKind | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const [actionError, setActionError] = useState<string | null>(null)
  const { target, viewerCan } = kase
  const words = TARGET_WORDS[kase.targetType]
  const name = targetName(target)
  const ownerName = target.owner.displayName ?? 'SwapSpace member'
  const badge = targetStateBadge(target)
  const href = targetHref(target)
  const timeZone = meta.exchange.limits.meeting.timeZone
  useDocumentTitle(`Report: ${name}`)

  const canDoAnything = viewerCan.dismiss || viewerCan.hide || viewerCan.suspend || viewerCan.restore

  function recorded(next: ReportCase) {
    onUpdated(next)
    setDialog(null)
    setActionError(null)
    const latest = next.history.find((h) => h.action !== 'view_exchange')
    setAnnouncement(
      latest
        ? `Action recorded: ${latest.actionLabel}${latest.reasonLabel ? ` · ${latest.reasonLabel}` : ''}.`
        : 'Action recorded.',
    )
  }

  return (
    <div className="container page">
      <BackLink />

      {actionError && (
        <Alert tone="error" title="That didn't work">
          <p>{actionError}</p>
        </Alert>
      )}

      <div className="detail-layout detail-layout--action-first">
        <div className="detail-layout__head">
          <header className="exchange-header">
            <p className="eyebrow">{words.label} report</p>
            <h1 className="exchange-header__title">{name}</h1>
            <div className="exchange-header__meta">
              <span className={`badge badge--${kase.status === 'open' ? 'warning' : 'neutral'}`}>
                <Icon name={kase.status === 'open' ? 'clock' : 'checkCircle'} size={14} />
                {kase.status === 'open'
                  ? `Open · ${kase.openReportCount} ${kase.openReportCount === 1 ? 'report' : 'reports'}`
                  : 'Closed'}
              </span>
              {badge && <span className={`badge badge--${badge.tone}`}>{badge.label}</span>}
            </div>
          </header>

          {/* Always in the page, so screen readers announce each change. */}
          <div
            role="status"
            className={announcement ? 'status-line status-line--success exchange-status-line' : undefined}
          >
            {announcement && (
              <>
                <Icon name="checkCircle" size={18} />
                <span>{announcement}</span>
              </>
            )}
          </div>
        </div>
        <aside className="detail-aside">
          <section className="card moderation-actions" aria-labelledby="decide-heading">
            <h2 id="decide-heading" className="editor-aside__label">
              Decide
            </h2>
            {canDoAnything ? (
              <>
                <div className="owner-card__actions">
                  {viewerCan.hide && (
                    <button type="button" className="button button--block" onClick={() => setDialog('hide_target')}>
                      <Icon name="archive" size={18} /> Hide {kase.targetType}
                    </button>
                  )}
                  {viewerCan.dismiss && (
                    <button
                      type="button"
                      className="button button--secondary button--block"
                      onClick={() => setDialog('dismiss_reports')}
                    >
                      <Icon name="check" size={18} /> Dismiss reports
                    </button>
                  )}
                  {viewerCan.suspend && (
                    <button
                      type="button"
                      className="button button--secondary button--block moderation-actions__danger"
                      onClick={() => setDialog('suspend_owner')}
                    >
                      <Icon name="ban" size={18} /> Suspend account
                    </button>
                  )}
                  {viewerCan.restore && (
                    <button
                      type="button"
                      className="button button--secondary button--block"
                      onClick={() => setDialog('restore')}
                    >
                      <Icon name="refresh" size={18} /> Restore {kase.targetType}
                    </button>
                  )}
                </div>
                <p className="small muted">Each action needs a reason and a note, and is recorded with your name.</p>
              </>
            ) : (
              <p className="small muted">
                {kase.status === 'open'
                  ? 'Nothing here is yours to decide.'
                  : 'This case is closed. Its history is below.'}
              </p>
            )}
          </section>
        </aside>

        <div className="detail-main">
          <section className="card" aria-labelledby="target-heading">
            <h2 id="target-heading" className="detail-section-title">
              <Icon name={words.icon} size={18} /> Reported {words.label.toLowerCase()}
            </h2>
            <dl className="detail-list detail-list--compact">
              {target.type !== 'user' && (
                <div>
                  <dt>Title</dt>
                  <dd>
                    <strong>{target.title}</strong>
                    {target.category && <span className="muted"> · {target.category}</span>}
                  </dd>
                </div>
              )}
              <div>
                <dt>{target.type === 'user' ? 'Person' : 'Posted by'}</dt>
                <dd>
                  <strong>{ownerName}</strong>
                  {target.owner.accountStatus === 'suspended' && <span className="muted"> · account suspended</span>}
                  {/* A report about a person may be about their photo: open it in the photo review. */}
                  {target.type === 'user' && (
                    <>
                      {' · '}
                      <Link to={`/people/${target.owner.id}`}>Profile</Link>
                      {' · '}
                      <Link to={`/moderation/photos?status=approved&user=${target.owner.id}`}>Their photo</Link>
                    </>
                  )}
                </dd>
              </div>
              <div>
                <dt>{target.type === 'user' ? 'Joined' : 'Posted'}</dt>
                <dd>{formatDate(target.createdAt)}</dd>
              </div>
            </dl>
            {target.description && <p className="detail-description moderation-quote">{target.description}</p>}
            {href && (
              <Link to={href} className="text-link">
                Open the {target.type} <Icon name="arrowRight" size={16} />
              </Link>
            )}
          </section>

          <section className="card" aria-labelledby="reports-heading">
            <h2 id="reports-heading" className="detail-section-title">
              <Icon name="flag" size={18} /> Reports ({kase.reports.length})
            </h2>
            <p className="small muted">Who reported is never shown, here or anywhere else.</p>
            <ol className="case-reports">
              {kase.reports.map((report, index) => (
                <li key={report.id} className="case-reports__item">
                  <p className="case-reports__head">
                    <strong>Report {index + 1}</strong> · {report.reasonLabel}
                    <span className="small muted">
                      {' '}
                      · {formatDate(report.createdAt)} · {report.statusLabel}
                    </span>
                  </p>
                  {report.details ? (
                    <blockquote className="moderation-quote">{report.details}</blockquote>
                  ) : (
                    <p className="small muted">No details given.</p>
                  )}
                </li>
              ))}
            </ol>
          </section>

          {kase.exchanges.map((exchange) => (
            <LinkedExchange key={exchange.id} exchange={exchange} meta={meta} timeZone={timeZone} />
          ))}

          <section className="card" aria-labelledby="history-heading">
            <h2 id="history-heading" className="detail-section-title">
              <Icon name="clock" size={18} /> Staff history
            </h2>
            {kase.history.length === 0 ? (
              <p className="small muted">No staff actions yet.</p>
            ) : (
              <ol className="timeline">
                {kase.history.map((item) => (
                  <li key={item.id} className="timeline__item">
                    <span className="timeline__icon" aria-hidden="true">
                      <Icon name={HISTORY_ICONS[item.action] ?? 'info'} size={14} />
                    </span>
                    <div>
                      <p className="timeline__text">
                        {item.actionLabel}
                        {item.reasonLabel && <span className="muted"> · {item.reasonLabel}</span>}
                      </p>
                      <p className="timeline__time small muted">
                        {item.actor.displayName ?? 'Staff member'} ·{' '}
                        <time dateTime={item.createdAt}>{formatCampusMoment(item.createdAt, timeZone)}</time>
                      </p>
                      {item.note && <p className="small moderation-note">Note: {item.note}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>

      <ActionDialog
        kind={dialog}
        kase={kase}
        meta={meta}
        ownerName={ownerName}
        onClose={() => setDialog(null)}
        onResolved={recorded}
        onRestored={() => {
          setDialog(null)
          setActionError(null)
          setAnnouncement(
            `Action recorded: ${meta.report.moderation?.actionLabels[`restore_${kase.targetType}`] ?? 'Restored'}.`,
          )
          onStale() // reload the case, with the new history entry
        }}
        onConflict={(message) => {
          setDialog(null)
          setActionError(message)
          onStale() // someone else acted meanwhile: show the case as it is now
        }}
      />
    </div>
  )
}

const HISTORY_ICONS: Record<string, IconName> = {
  dismiss_reports: 'check',
  hide_listing: 'archive',
  hide_need: 'archive',
  restore_listing: 'refresh',
  restore_need: 'refresh',
  suspend_account: 'ban',
  view_exchange: 'file',
}

function LinkedExchange({ exchange, meta, timeZone }: { exchange: StaffExchange; meta: Meta; timeZone: string }) {
  const name = (p: { displayName: string | null }) => p.displayName ?? 'SwapSpace member'
  // Staff are neither participant, so every event reads in the third person.
  const text = (type: string, actor: { displayName: string | null }) =>
    meta.exchange.events.find((e) => e.value === type)?.other.replace('{name}', name(actor)) ?? type
  return (
    <section className="card" aria-labelledby={`exchange-${exchange.id}`}>
      <h2 id={`exchange-${exchange.id}`} className="detail-section-title">
        <Icon name="swap" size={18} /> Linked exchange
      </h2>
      <p className="small muted">
        Your first look at it was recorded. Contact details and meeting plans are never shown to staff.
      </p>
      <dl className="detail-list detail-list--compact">
        <div>
          <dt>Between</dt>
          <dd>
            <strong>{name(exchange.requester)}</strong> (asked) and <strong>{name(exchange.owner)}</strong> (owner)
          </dd>
        </div>
        <div>
          <dt>Listing</dt>
          <dd>
            <Link to={`/listings/${exchange.listing.id}`}>{exchange.listing.title}</Link>
          </dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>{exchange.statusLabel}</dd>
        </div>
      </dl>
      <figure className="request-note">
        <blockquote>{exchange.note}</blockquote>
        <figcaption className="small muted">{name(exchange.requester)} wrote</figcaption>
      </figure>
      <ol className="timeline">
        {exchange.events.map((event) => (
          <li key={event.id} className="timeline__item">
            <span className="timeline__icon" aria-hidden="true">
              <Icon name={eventIcon(event.type)} size={14} />
            </span>
            <div>
              <p className="timeline__text">
                {text(event.type, event.actor)}
                {event.reasonLabel && <span className="muted"> · {event.reasonLabel}</span>}
              </p>
              <p className="timeline__time small muted">
                <time dateTime={event.createdAt}>{formatCampusMoment(event.createdAt, timeZone)}</time>
              </p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

// ---------------------------------------------------------------------------------------
// The action dialog: reason + internal note + confirm (HCI: error prevention).
// ---------------------------------------------------------------------------------------

interface ActionDialogProps {
  kind: DialogKind | null
  kase: ReportCase
  meta: Meta
  ownerName: string
  onClose: () => void
  onResolved: (kase: ReportCase) => void
  onRestored: () => void
  onConflict: (message: string) => void
}

function dialogText(kind: DialogKind, kase: ReportCase, ownerName: string) {
  const what = kase.targetType
  const reports = `${kase.openReportCount} open ${kase.openReportCount === 1 ? 'report' : 'reports'}`
  switch (kind) {
    case 'hide_target':
      return {
        title: `Hide this ${what}?`,
        confirm: `Hide ${what}`,
        body:
          what === 'listing'
            ? `Other students won't see it any more, and its pending requests are cancelled. ${ownerName} sees “Hidden by a moderator” with the rule you choose, never your note. The ${reports} close as resolved. You can restore it later.`
            : `Other students won't see it any more. ${ownerName} sees “Hidden by a moderator” with the rule you choose, never your note. The ${reports} close as resolved. You can restore it later.`,
        legend: 'Which rule does it break?',
      }
    case 'dismiss_reports':
      return {
        title: 'Dismiss these reports?',
        confirm: 'Dismiss reports',
        body: `The ${reports} close as dismissed. Nothing changes for ${ownerName}, and they're never told.`,
        legend: 'Why dismiss them?',
      }
    case 'suspend_owner':
      return {
        title: `Suspend ${ownerName}'s account?`,
        confirm: 'Suspend account',
        body: `${ownerName} can't use SwapSpace until an admin reinstates the account, and their posts disappear from Browse. Their pending requests are cancelled; accepted exchanges stay. The ${reports} close as resolved.`,
        legend: 'Which rule did they break?',
      }
    case 'restore':
      return {
        title: `Restore this ${what}?`,
        confirm: `Restore ${what}`,
        body: `Other students can see it again. Requests cancelled by the hide stay cancelled.`,
        legend: 'Why restore it?',
      }
  }
}

function reasonsFor(kind: DialogKind, kase: ReportCase, meta: Meta): { code: string; label: string }[] {
  const mod = meta.report.moderation
  if (kind === 'dismiss_reports') return mod?.dismissReasons ?? []
  if (kind === 'restore') return mod?.restoreReasons ?? []
  if (kind === 'hide_target') return meta.report.reasons[kase.targetType] // a rule that fits the post
  // Suspending: any rule (every report reason, once each, in the API's order).
  const seen = new Set<string>()
  return meta.report.targetTypes
    .flatMap((type) => meta.report.reasons[type])
    .filter((r) => !seen.has(r.code) && seen.add(r.code))
    .sort((a, b) => Number(a.code === 'other') - Number(b.code === 'other')) // "Other" last
}

function ActionDialog({ kind, kase, meta, ownerName, onClose, onResolved, onRestored, onConflict }: ActionDialogProps) {
  const id = useId()
  const ref = useRef<HTMLDialogElement>(null)
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<{ reason?: string; note?: string }>({})
  const [sendError, setSendError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const limits = meta.report.moderation?.limits ?? { noteMin: 10, noteMax: 500 }

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (kind && !dialog.open) {
      setReason('')
      setNote('')
      setErrors({})
      setSendError(null)
      dialog.showModal()
      dialog.querySelector<HTMLInputElement>('input[type="radio"]')?.focus()
    } else if (!kind && dialog.open) {
      dialog.close()
    }
  }, [kind])

  const text = kind ? dialogText(kind, kase, ownerName) : null
  const reasons = kind ? reasonsFor(kind, kase, meta) : []

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!kind) return
    const trimmed = note.trim()
    const next: typeof errors = {}
    if (!reason) next.reason = 'Choose a reason'
    if (!trimmed) next.note = 'Add an internal note: what you checked and why'
    setErrors(next)
    if (next.reason || next.note) return

    setBusy(true)
    setSendError(null)
    try {
      if (kind === 'restore') {
        await restorePost(kase.targetType === 'need' ? 'need' : 'listing', kase.target.id, { reason, note: trimmed })
        onRestored()
      } else {
        onResolved(await resolveReportCase(kase.reportId, { action: kind, reason, note: trimmed }))
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        onConflict(err.message)
        return
      }
      const fields = fieldErrors(err)
      if (fields) setErrors(fields)
      else setSendError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={ref}
      className="dialog report-dialog"
      aria-labelledby={`${id}-title`}
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onClose()
      }}
    >
      {kind && text && (
        <form onSubmit={(event) => void submit(event)} noValidate>
          <h2 id={`${id}-title`} className="dialog__title">
            {text.title}
          </h2>
          <p className="dialog__body">{text.body}</p>

          <fieldset className="reason-picker" aria-describedby={errors.reason ? `${id}-reason-error` : undefined}>
            <legend className="field__label">{text.legend}</legend>
            {reasons.map((r) => (
              <label key={r.code} className="reason-picker__option">
                <input
                  type="radio"
                  name={`${id}-reason`}
                  value={r.code}
                  checked={reason === r.code}
                  aria-invalid={errors.reason ? true : undefined}
                  onChange={() => {
                    setReason(r.code)
                    setErrors((e) => ({ ...e, reason: undefined }))
                  }}
                />
                {r.label}
              </label>
            ))}
            {errors.reason && (
              <p className="field__error" id={`${id}-reason-error`}>
                <Icon name="alert" size={16} /> <span>{errors.reason}</span>
              </p>
            )}
          </fieldset>

          <TextAreaField
            label="Internal note"
            hint={`Staff only, ${limits.noteMin}–${limits.noteMax} characters. ${ownerName} never sees it.`}
            value={note}
            rows={3}
            aside={<Counter length={note.trim().length} limit={limits.noteMax} />}
            error={errors.note}
            onChange={(event) => {
              setNote(event.target.value)
              if (errors.note) setErrors((e) => ({ ...e, note: undefined }))
            }}
          />

          {sendError && (
            <Alert tone="error" title="Nothing was changed">
              <p>{sendError}</p>
            </Alert>
          )}

          <div className="dialog__actions">
            <button type="button" className="button button--secondary" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button
              type="submit"
              className={`button${kind === 'suspend_owner' ? ' button--danger' : ''}`}
              disabled={busy}
            >
              {busy ? (
                <>
                  <Spinner /> Saving…
                </>
              ) : (
                text.confirm
              )}
            </button>
          </div>
        </form>
      )}
    </dialog>
  )
}

// The API's 400 field messages (e.g. the note's minimum length), under the right field.
function fieldErrors(err: unknown): { reason?: string; note?: string } | null {
  if (!(err instanceof ApiError) || err.code !== 'VALIDATION_ERROR') return null
  const issues = (err.details as { issues?: { field: string | null; message: string }[] } | undefined)?.issues ?? []
  const found: { reason?: string; note?: string } = {}
  for (const issue of issues) {
    if (issue.field === 'reason' || issue.field === 'note') found[issue.field] ??= issue.message
  }
  return found.reason || found.note ? found : null
}
