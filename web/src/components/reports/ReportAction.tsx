import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { ApiError } from '../../api/client'
import { createReport, loadReportOptions, type ReportOptions, type ReportTargetType } from '../../api/reports'
import { errorMessage } from '../../lib/errorMessage'
import { Counter } from '../ui/Counter'
import { Alert, Spinner } from '../ui/Feedback'
import { TextAreaField } from '../ui/FormFields'
import { Icon } from '../ui/Icon'

// SAFE-01: "Report" as a quiet link (DESIGN.md §5: ghost/link for low-priority actions), and the
// dialog it opens. Reporting must never feel risky, so the reassurance line is visible BEFORE
// sending, and it takes two choices: a reason, then Send report.
// The reasons, which reason needs details, and the limits all come from GET /report-options.

export interface ReportTarget {
  type: ReportTargetType
  id: string
  exchangeId?: string // person reports from an exchange page
}

interface ReportActionProps {
  target: ReportTarget
  label: string // "Report listing", "Report need", "Report Sara"
  title: string // dialog heading: "Report this listing", "Report Sara"
}

type Outcome = { tone: 'success' | 'info'; text: string }

export function ReportAction({ target, label, title }: ReportActionProps) {
  const [open, setOpen] = useState(false)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const outcomeRef = useRef<HTMLParagraphElement>(null)

  // Fetch the reasons early (once per visit), so the dialog opens with them ready.
  useEffect(() => {
    loadReportOptions().catch(() => undefined) // the dialog shows the error and a retry
  }, [])

  // The link is replaced by the message, so move focus there (otherwise it would be lost).
  useEffect(() => {
    if (outcome) outcomeRef.current?.focus()
  }, [outcome])

  // The dialog stays mounted after sending, so it is closed properly (its effect runs first)
  // before focus moves to the message that replaces the link.
  return (
    <>
      {outcome ? (
        <p
          ref={outcomeRef}
          tabIndex={-1}
          role="status"
          className={`status-line status-line--${outcome.tone} report-outcome`}
        >
          <Icon name={outcome.tone === 'success' ? 'checkCircle' : 'info'} size={18} />
          <span>{outcome.text}</span>
        </p>
      ) : (
        <button type="button" className="link-button report-link" onClick={() => setOpen(true)}>
          <Icon name="flag" size={16} />
          {label}
        </button>
      )}
      <ReportDialog
        open={open}
        target={target}
        title={title}
        onClose={() => setOpen(false)}
        onDone={(result) => {
          setOpen(false)
          setOutcome(result)
        }}
      />
    </>
  )
}

interface ReportDialogProps {
  open: boolean
  target: ReportTarget
  title: string
  onClose: () => void
  onDone: (outcome: Outcome) => void
}

function ReportDialog({ open, target, title, onClose, onDone }: ReportDialogProps) {
  const id = useId()
  const ref = useRef<HTMLDialogElement>(null)
  const [options, setOptions] = useState<ReportOptions | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [details, setDetails] = useState('')
  const [errors, setErrors] = useState<{ reason?: string; details?: string }>({})
  const [sendError, setSendError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  function load() {
    setLoadError(null)
    loadReportOptions().then(setOptions, (err: unknown) => setLoadError(errorMessage(err)))
  }

  // Open/close the native modal. A fresh, empty form every time it opens.
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      setReason('')
      setDetails('')
      setErrors({})
      setSendError(null)
      load()
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  // Start on the first reason (the first of the two choices), once the reasons are there.
  // While they load, the browser has put focus on Cancel, the only button.
  useEffect(() => {
    if (open && options) ref.current?.querySelector<HTMLInputElement>('input[type="radio"]')?.focus()
  }, [open, options])

  const reasons = options?.reasons[target.type] ?? []
  const chosen = reasons.find((r) => r.code === reason)
  const limits = options?.limits

  async function submit(event: FormEvent) {
    event.preventDefault()
    const text = details.trim()
    const next: typeof errors = {}
    if (!chosen) next.reason = 'Choose a reason'
    else if (chosen.detailsRequired && !text) next.details = "Tell us what's wrong"
    setErrors(next)
    if (next.reason || next.details) return

    setBusy(true)
    setSendError(null)
    try {
      await createReport({
        targetType: target.type,
        targetId: target.id,
        reason,
        ...(text ? { details: text } : {}),
        ...(target.exchangeId ? { exchangeId: target.exchangeId } : {}),
      })
      onDone({ tone: 'success', text: 'Thanks for reporting. A moderator will review it.' })
    } catch (err) {
      if (err instanceof ApiError && err.code === 'ALREADY_REPORTED') {
        // Not a failure for the student: their earlier report is still waiting.
        onDone({ tone: 'info', text: err.message })
        return
      }
      const fields = fieldErrors(err)
      if (fields) setErrors(fields)
      else setSendError(errorMessage(err)) // the dialog stays open, so nothing typed is lost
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
        // Esc: ignored while sending, otherwise the same as Cancel.
        event.preventDefault()
        if (!busy) onClose()
      }}
    >
      <form onSubmit={(event) => void submit(event)} noValidate>
        <h2 id={`${id}-title`} className="dialog__title">
          {title}
        </h2>

        {loadError ? (
          <Alert tone="error" title="We couldn't load the reasons">
            <p>{loadError}</p>
            <button type="button" className="link-button" onClick={load}>
              Try again
            </button>
          </Alert>
        ) : !options ? (
          <p className="muted">
            <Spinner /> Loading…
          </p>
        ) : (
          <>
            <fieldset
              className="reason-picker report-dialog__reasons"
              aria-describedby={errors.reason ? `${id}-reason-error` : undefined}
            >
              <legend className="field__label">What's wrong?</legend>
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
                      setErrors({})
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
              label={chosen?.detailsRequired ? 'Details (required)' : 'Details (optional)'}
              hint="What happened? Only moderators read this."
              value={details}
              rows={3}
              maxLength={limits ? limits.detailsMax + 50 : undefined} // a little slack: the counter warns first
              aside={limits && <Counter length={details.trim().length} limit={limits.detailsMax} />}
              error={errors.details}
              onChange={(event) => {
                setDetails(event.target.value)
                if (errors.details) setErrors((e) => ({ ...e, details: undefined }))
              }}
            />

            <p className="report-dialog__assurance small">
              <Icon name="shield" size={16} />
              <span>Moderators review every report. The person won't know who reported them.</span>
            </p>
          </>
        )}

        {sendError && (
          <Alert tone="error" title="Your report wasn't sent">
            <p>{sendError}</p>
          </Alert>
        )}

        <div className="dialog__actions">
          <button type="button" className="button button--secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          {options && (
            <button type="submit" className="button" disabled={busy}>
              {busy ? (
                <>
                  <Spinner /> Sending…
                </>
              ) : (
                'Send report'
              )}
            </button>
          )}
        </div>
      </form>
    </dialog>
  )
}

// The API's 400 field messages (e.g. "Add a bit more detail (at least 10 characters)"),
// shown under the right field. Null when the error isn't about our two fields.
function fieldErrors(err: unknown): { reason?: string; details?: string } | null {
  if (!(err instanceof ApiError) || err.code !== 'VALIDATION_ERROR') return null
  const issues = (err.details as { issues?: { field: string | null; message: string }[] } | undefined)?.issues ?? []
  const found: { reason?: string; details?: string } = {}
  for (const issue of issues) {
    if (issue.field === 'reason' || issue.field === 'details') found[issue.field] ??= issue.message
  }
  return found.reason || found.details ? found : null
}
