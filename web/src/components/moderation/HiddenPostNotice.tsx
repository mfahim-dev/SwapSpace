import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createAppeal, type HiddenNotice } from '../../api/appeals'
import { ApiError } from '../../api/client'
import { loadReportOptions } from '../../api/reports'
import { errorMessage } from '../../lib/errorMessage'
import { fieldErrorsOf } from '../../lib/fieldErrors'
import { formatDate } from '../../lib/format'
import { useLoader } from '../../lib/useLoader'
import { Counter } from '../ui/Counter'
import { Alert } from '../ui/Feedback'
import { FormDialog } from '../ui/FormDialog'
import { TextAreaField } from '../ui/FormFields'
import { Icon } from '../ui/Icon'

// "Hidden by a moderator: <reason>" on a listing / need page, for its owner (and staff), plus
// the appeal (docs/moderation.md §4a): Ask for a review → waiting → the answer. Whether the
// owner may still ask comes from the API (viewerCan.appeal); this only shows it.

interface HiddenPostNoticeProps {
  kind: 'listing' | 'need'
  notice: HiddenNotice
  isOwner: boolean
  canAppeal: boolean
  children: ReactNode // what hiding means for this kind of post
  // Fetch the post again after an appeal was sent (the notice then shows "waiting").
  onAppealed: () => Promise<void>
}

type Outcome = { tone: 'success' | 'info'; text: string }

export function HiddenPostNotice({ kind, notice, isOwner, canAppeal, children, onAppealed }: HiddenPostNoticeProps) {
  const [open, setOpen] = useState(false)
  const [formKey, setFormKey] = useState(0) // a new key = an empty form each time it opens
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const outcomeRef = useRef<HTMLParagraphElement>(null)

  // The button is replaced by the message, so move focus there (otherwise it would be lost).
  useEffect(() => {
    if (outcome) outcomeRef.current?.focus()
  }, [outcome])

  const appeal = notice.appeal ?? null
  const title = `Hidden by a moderator${notice.hiddenReasonLabel ? `: ${notice.hiddenReasonLabel}` : ''}`

  return (
    <div className="hidden-notice">
      <Alert tone="warning" title={title}>
        {children}
      </Alert>

      {outcome && (
        <p ref={outcomeRef} tabIndex={-1} role="status" className={`status-line status-line--${outcome.tone} report-outcome`}>
          <Icon name={outcome.tone === 'success' ? 'checkCircle' : 'info'} size={18} />
          <span>{outcome.text}</span>
        </p>
      )}

      {appeal ? (
        <AppealState appeal={appeal} isOwner={isOwner} />
      ) : (
        isOwner &&
        !outcome &&
        (canAppeal && notice.actionId ? (
          <div className="hidden-notice__appeal">
            <p>
              Think this was a mistake? You can ask for a review
              {notice.appealableUntil ? ` until ${formatDate(notice.appealableUntil)}` : ''}. A different moderator will
              look at it.
            </p>
            <button
              type="button"
              className="button button--secondary"
              onClick={() => {
                setFormKey((k) => k + 1)
                setOpen(true)
              }}
            >
              Ask for a review
            </button>
          </div>
        ) : (
          notice.appealableUntil && (
            <p className="small muted hidden-notice__appeal">
              The time to ask for a review ended on {formatDate(notice.appealableUntil)}.
            </p>
          )
        ))
      )}

      {notice.actionId && (
        <AppealDialog
          key={formKey}
          open={open}
          kind={kind}
          actionId={notice.actionId}
          onClose={() => setOpen(false)}
          onDone={async (result) => {
            setOpen(false)
            await onAppealed().catch(() => undefined) // the message below is enough if this fails
            setOutcome(result)
          }}
        />
      )}
    </div>
  )
}

// What happened to the appeal, in the API's words (status label + the decision's reason label).
function AppealState({ appeal, isOwner }: { appeal: NonNullable<HiddenNotice['appeal']>; isOwner: boolean }) {
  if (appeal.status === 'pending') {
    return (
      <p className="status-line status-line--info report-outcome">
        <Icon name="clock" size={18} />
        <span>
          {isOwner
            ? `You asked for a review on ${formatDate(appeal.createdAt)}. A different moderator will look at it, and the answer will show here.`
            : `The owner asked for a review on ${formatDate(appeal.createdAt)}: ${appeal.statusLabel}.`}
        </span>
      </p>
    )
  }
  return (
    <div className="hidden-notice__appeal">
      <p>
        <strong>{appeal.statusLabel}</strong>
        {appeal.decidedAt && ` on ${formatDate(appeal.decidedAt)}`}
        {appeal.decidedReasonLabel && `: ${appeal.decidedReasonLabel}`}.
      </p>
      {isOwner && <p className="small muted">A decision on a review is final. You can ask for a review only once.</p>}
    </div>
  )
}

interface AppealDialogProps {
  open: boolean
  kind: 'listing' | 'need'
  actionId: string
  onClose: () => void
  onDone: (outcome: Outcome) => Promise<void>
}

function AppealDialog({ open, kind, actionId, onClose, onDone }: AppealDialogProps) {
  const options = useLoader('report-options', loadReportOptions)
  const limits = options.state.status === 'ready' ? options.state.data.moderation?.appeals?.limits : undefined
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<string | undefined>()

  async function submit() {
    setBusy(true)
    setError(null)
    setFieldError(undefined)
    try {
      await createAppeal({ actionId, message })
      await onDone({
        tone: 'success',
        text: 'Sent. A different moderator will review it, and the answer will show here.',
      })
    } catch (err) {
      const fields = fieldErrorsOf(err, ['message'] as const)
      if (fields) setFieldError(fields.message)
      else if (err instanceof ApiError && err.status === 409) {
        // Already asked, restored meanwhile, or too late: the page is out of date, so refresh it.
        await onDone({ tone: 'info', text: err.message })
      } else setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <FormDialog
      open={open}
      title="Ask for a review"
      description={
        <p>
          Tell the moderators why you think hiding your {kind} was a mistake. A different moderator from the one who hid
          it will decide. You can ask once.
        </p>
      }
      submitLabel="Send for review"
      busyLabel="Sending…"
      busy={busy}
      error={error}
      onSubmit={() => void submit()}
      onClose={onClose}
    >
      <TextAreaField
        label="Your message"
        hint={`Moderators see it together with your ${kind}.${limits ? ` At least ${limits.messageMin} characters.` : ''}`}
        value={message}
        rows={5}
        aside={limits && <Counter length={message.trim().length} limit={limits.messageMax} />}
        error={fieldError}
        onChange={(event) => setMessage(event.target.value)}
      />
    </FormDialog>
  )
}
