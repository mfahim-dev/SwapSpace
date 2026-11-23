import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { ApiError } from '../../api/client'
import {
  acceptExchange,
  changeExchangeStatus,
  declineExchange,
  getExchange,
  withdrawExchange,
  type Exchange,
  type ExchangeEvent,
} from '../../api/exchanges'
import { labelFor } from '../../api/listings'
import type { MyProfile } from '../../api/me'
import { RequireSignedIn } from '../../auth/RequireSignedIn'
import { ContactCard } from '../../components/exchanges/ContactCard'
import { ExchangeMetaGate, ExchangeStatusBadge, Stepper } from '../../components/exchanges/exchangeDisplay'
import {
  directionText,
  eventIcon,
  eventText,
  otherPerson,
  personName,
  type ExchangeMeta,
} from '../../components/exchanges/exchangeText'
import { MeetingCard } from '../../components/exchanges/MeetingCard'
import { PostArt } from '../../components/listings/PostArt'
import { ReportAction } from '../../components/reports/ReportAction'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { Alert, LoadingScreen, Spinner } from '../../components/ui/Feedback'
import { Icon } from '../../components/ui/Icon'
import { FirstTimeHint } from '../../components/ui/FirstTimeHint'
import { EmptyState, ErrorState } from '../../components/ui/StateMessage'
import { formatCampusDate, formatCampusDay, formatCampusMoment } from '../../lib/campusTime'
import { errorMessage } from '../../lib/errorMessage'
import { useDocumentTitle } from '../../lib/useDocumentTitle'
import { useLoader } from '../../lib/useLoader'
import { Avatar } from '../../components/ui/Avatar'

// EXC-03: one exchange from request to completion. The page answers three questions,
// in this order: what's happening (status + progress), what do I do now (What's next,
// with exactly the buttons the API allows in viewerCan), and what happened (History).

export function ExchangePage() {
  return (
    <RequireSignedIn>
      {(profile) => <ExchangeMetaGate>{(meta) => <ExchangeLoader meta={meta} profile={profile} />}</ExchangeMetaGate>}
    </RequireSignedIn>
  )
}

function ExchangeLoader({ meta, profile }: { meta: ExchangeMeta; profile: MyProfile }) {
  const { id = '' } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { state, reload, setData } = useLoader(`exchange:${id}`, () => getExchange(id))
  const [flash] = useState((location.state as { flash?: string } | null)?.flash ?? null)
  useEffect(() => {
    if (location.state) navigate(location.pathname, { replace: true, state: null })
  }, [location, navigate])
  useDocumentTitle(state.status === 'ready' ? state.data.listing.title : 'Exchange')

  if (state.status === 'loading') return <LoadingScreen message="Loading exchange…" />
  if (state.status === 'error') {
    return (
      <div className="container page">
        {state.error instanceof ApiError && state.error.status === 404 ? (
          <EmptyState
            icon="swap"
            title="Exchange not found"
            action={
              <Link to="/exchanges" className="button button--secondary">
                Your exchanges
              </Link>
            }
          >
            Only the two students in an exchange can open it. Check the link.
          </EmptyState>
        ) : (
          <ErrorState title="We couldn't load this exchange" error={state.error} onRetry={reload} />
        )}
      </div>
    )
  }
  return (
    <ExchangeView
      exchange={state.data}
      meta={meta}
      profile={profile}
      flash={flash === 'sent' ? 'Request sent' : null}
      onUpdated={setData}
      onStale={reload}
    />
  )
}

const MEETING_STEPS = ['plan_meeting', 'confirm_meeting', 'awaiting_meeting_confirmation']

type DialogKind = 'decline' | 'withdraw' | 'cancel' | 'start' | 'confirm'

interface ExchangeViewProps {
  exchange: Exchange
  meta: ExchangeMeta
  profile: MyProfile
  flash: string | null
  onUpdated: (exchange: Exchange) => void
  onStale: () => void
}

function ExchangeView({ exchange, meta, profile, flash, onUpdated, onStale }: ExchangeViewProps) {
  // The status line after an action (DESIGN.md §5): what happened + the API's next step, in
  // the API's own words (event text from /exchange-options, nextStep.label).
  const [announcement, setAnnouncement] = useState('')
  const [actionError, setActionError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [dialog, setDialog] = useState<DialogKind | null>(null)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState<string | null>(null)

  const other = otherPerson(exchange)
  const otherName = personName(other)
  const timeZone = meta.exchange.limits.meeting.timeZone
  const modeLabel = labelFor(meta.options.exchangeModes, exchange.mode)
  const { viewerCan, nextStep } = exchange

  function updated(next: Exchange, fallback: string) {
    onUpdated(next)
    setAnnouncement(statusLine(next, meta) ?? fallback)
    setActionError(null)
  }

  async function run(key: string, action: () => Promise<Exchange>, message: string) {
    setBusy(key)
    setActionError(null)
    try {
      updated(await action(), message)
      setDialog(null)
    } catch (err) {
      setDialog(null)
      setActionError(errorMessage(err))
      // The other person may have acted meanwhile: show the exchange as it is now.
      if (err instanceof ApiError && err.status === 409) onStale()
    } finally {
      setBusy(null)
    }
  }

  function openDialog(kind: DialogKind) {
    setReason('')
    setReasonError(null)
    setDialog(kind)
  }

  function confirmDialog() {
    switch (dialog) {
      case 'decline':
        return void run('decline', () => declineExchange(exchange.id, reason || undefined), 'Request declined.')
      case 'withdraw':
        return void run('withdraw', () => withdrawExchange(exchange.id), 'Request withdrawn.')
      case 'cancel':
        if (!reason) {
          setReasonError('Choose a reason')
          return
        }
        return void run('cancel', () => changeExchangeStatus(exchange.id, 'cancelled', reason), 'Exchange cancelled.')
      case 'start':
        return void run('start', () => changeExchangeStatus(exchange.id, 'in_progress'), 'Marked as handed over.')
      case 'confirm':
        return void run(
          'confirm',
          () => changeExchangeStatus(exchange.id, 'completed'),
          'Thanks, your confirmation is saved.',
        )
    }
  }

  const ended = exchange.status === 'rejected' || exchange.status === 'cancelled'
  // One primary action per screen (DESIGN.md §6.1): when the "Your move" card shows a primary
  // button, the buttons in the cards below are secondary. Which buttons exist is still the API's
  // call (viewerCan, nextStep); this only decides how they look.
  const nextHasPrimary =
    !ended &&
    (viewerCan.accept ||
      viewerCan.confirm ||
      MEETING_STEPS.includes(nextStep.code) ||
      (viewerCan.start && nextStep.code === 'hand_over'))
  const endEvent = ended
    ? [...(exchange.events ?? [])]
        .reverse()
        .find((e) =>
          [
            'rejected',
            'cancelled',
            'withdrawn',
            'listing_archived',
            'listing_hidden',
            'account_suspended',
            'account_closing',
          ].includes(e.type),
        )
    : undefined

  return (
    <div className="container page">
      <Link to="/exchanges" className="back-link">
        <Icon name="arrowLeft" size={16} />
        Exchanges
      </Link>

      {flash && (
        <Alert tone="success" title={flash}>
          <p>We'll show {otherName}'s answer here and on your Exchanges page.</p>
        </Alert>
      )}
      {actionError && (
        <Alert tone="error" title="That didn't work">
          <p>{actionError}</p>
        </Alert>
      )}

      <header className="exchange-header">
        <p className="eyebrow">{directionText(exchange)}</p>
        <h1 className="exchange-header__title">{exchange.listing.title}</h1>
        <div className="exchange-header__meta">
          <ExchangeStatusBadge status={exchange.status} options={meta.exchange} />
          <span className="tag">{modeLabel}</span>
          <span className="small muted">Requested {formatCampusMoment(exchange.createdAt, timeZone)}</span>
        </div>
      </header>

      <Stepper exchange={exchange} options={meta.exchange} />

      {/* Phones: who and what, in one compact row under the progress (the side column with the
          full card moves to the end of the page there). Hidden from 768px by CSS. */}
      <div className="exchange-summary">
        <Link to={`/people/${other.id}`} className="exchange-summary__person">
          <Avatar name={other.displayName} fallback={'S'} photoUrl={other.photoUrl} size="sm" />
          <span>{otherName}</span>
        </Link>
        <Link to={`/listings/${exchange.listing.id}`} className="exchange-summary__listing">
          <PostArt kind="offer" size="thumb" seed={exchange.listing.id} type={exchange.listing.type} />
          <span>{exchange.viewerRole === 'owner' ? 'Your listing' : 'View listing'}</span>
        </Link>
      </div>

      {/* Always in the page (empty when quiet), so screen readers announce each change. */}
      <div role="status" className={announcement ? 'status-line status-line--success exchange-status-line' : undefined}>
        {announcement && (
          <>
            <Icon name="checkCircle" size={18} />
            <span>{announcement}</span>
          </>
        )}
      </div>

      <FirstTimeHint id="exchange" title="This page follows your exchange to the end">
        <p>
          The steps above show where it is. The card below always says whose move it is and shows only the buttons that
          make sense right now. The history at the bottom lists everything that happened.
        </p>
      </FirstTimeHint>

      <div className="detail-layout">
        <div className="detail-main">
          {ended ? (
            <section className="card exchange-ended" aria-labelledby="ended-heading">
              <h2 id="ended-heading" className="exchange-card__title">
                <Icon name="info" size={20} /> This exchange has ended
              </h2>
              {endEvent && (
                <p>
                  {eventText(endEvent, exchange, meta.exchange)}
                  {exchange.endedAt && ` on ${formatCampusDay(exchange.endedAt, timeZone)}`}.
                  {endEvent.reason && <> Reason: {endEvent.reason.label}.</>}
                </p>
              )}
              <Link to="/listings" className="text-link">
                Find something else <Icon name="arrowRight" size={16} />
              </Link>
            </section>
          ) : (
            <NextStepCard exchange={exchange} otherName={otherName} timeZone={timeZone} busy={busy}>
              {viewerCan.accept && (
                <button
                  type="button"
                  className="button"
                  disabled={busy !== null}
                  onClick={() => void run('accept', () => acceptExchange(exchange.id), 'Request accepted.')}
                >
                  {busy === 'accept' ? (
                    <>
                      <Spinner /> Accepting…
                    </>
                  ) : (
                    <>
                      <Icon name="check" size={18} /> Accept request
                    </>
                  )}
                </button>
              )}
              {viewerCan.reject && (
                <button type="button" className="button button--secondary" onClick={() => openDialog('decline')}>
                  Decline
                </button>
              )}
              {viewerCan.confirm && (
                <button type="button" className="button" onClick={() => openDialog('confirm')}>
                  <Icon name="checkCircle" size={18} /> Confirm it's done
                </button>
              )}
              {/* The meeting is planned and confirmed in its own card, so here we only point to it. */}
              {MEETING_STEPS.includes(nextStep.code) && (
                <a href="#meeting-heading" className="button">
                  <Icon name="calendar" size={18} />
                  {nextStep.code === 'confirm_meeting'
                    ? 'Check the plan'
                    : nextStep.code === 'plan_meeting'
                      ? 'Plan the meeting'
                      : 'See the plan'}
                </a>
              )}
              {viewerCan.start && nextStep.code === 'hand_over' && (
                <button type="button" className="button" onClick={() => openDialog('start')}>
                  <Icon name="box" size={18} /> Mark as handed over
                </button>
              )}
              {viewerCan.withdraw && (
                <button type="button" className="button button--secondary" onClick={() => openDialog('withdraw')}>
                  Withdraw request
                </button>
              )}
            </NextStepCard>
          )}
          {!ended && ((viewerCan.start && nextStep.code !== 'hand_over') || viewerCan.cancel) && (
            <div className="quiet-actions">
              {viewerCan.start && nextStep.code !== 'hand_over' && (
                <button type="button" className="link-button" onClick={() => openDialog('start')}>
                  Already handed over? Mark as handed over
                </button>
              )}
              {viewerCan.cancel && (
                <button type="button" className="link-button link-button--danger" onClick={() => openDialog('cancel')}>
                  Cancel this exchange
                </button>
              )}
            </div>
          )}

          <MeetingCard
            exchange={exchange}
            meta={meta}
            onUpdated={updated}
            onStale={onStale}
            primaryElsewhere={nextHasPrimary}
          />
          <ContactCard
            exchange={exchange}
            meta={meta}
            profile={profile}
            onUpdated={updated}
            primaryElsewhere={nextHasPrimary}
          />
          <RequestDetails exchange={exchange} meta={meta} />
          <History exchange={exchange} meta={meta} />
        </div>

        <aside className="detail-aside">
          <section className="card owner-card" aria-labelledby="person-heading">
            <h2 id="person-heading" className="editor-aside__label">
              {exchange.viewerRole === 'requester' ? 'Offered by' : 'Requested by'}
            </h2>
            <div className="owner-card__person">
              <Avatar name={other.displayName} fallback={'S'} photoUrl={other.photoUrl} size="lg" />
              <p className="owner-card__name">
                <Link to={`/people/${other.id}`} className="owner-card__link">
                  {otherName}
                </Link>
              </p>
            </div>
            <Link to={`/listings/${exchange.listing.id}`} className="listing-link">
              <PostArt kind="offer" size="thumb" seed={exchange.listing.id} type={exchange.listing.type} />
              <span>
                <span className="listing-link__title">{exchange.listing.title}</span>
                <span className="small muted">{exchange.viewerRole === 'owner' ? 'Your listing' : 'View listing'}</span>
              </span>
            </Link>
            {/* Any participant may report the other one; the exchange goes with it as context. */}
            <ReportAction
              target={{ type: 'user', id: other.id, exchangeId: exchange.id }}
              label={`Report ${otherName}`}
              title={`Report ${otherName}`}
            />
          </section>

          <section className="safety-card" aria-labelledby="safety-heading">
            <h2 id="safety-heading" className="safety-card__title">
              <Icon name="shield" size={18} /> Meeting safely
            </h2>
            <ul>
              <li>Meet in a busy, public place on campus.</li>
              <li>Check the item before you hand anything over.</li>
              <li>SwapSpace never involves money. Don't send any.</li>
            </ul>
          </section>
        </aside>
      </div>

      <ConfirmDialog
        open={dialog !== null}
        title={DIALOGS[dialog ?? 'start'].title(otherName)}
        confirmLabel={DIALOGS[dialog ?? 'start'].confirm}
        busyLabel="Saving…"
        tone={dialog === 'cancel' || dialog === 'decline' || dialog === 'withdraw' ? 'danger' : 'default'}
        busy={busy !== null}
        onConfirm={confirmDialog}
        onCancel={() => setDialog(null)}
      >
        <p>{DIALOGS[dialog ?? 'start'].body(otherName, exchange)}</p>
        {(dialog === 'decline' || dialog === 'cancel') && (
          <ReasonPicker
            legend={dialog === 'decline' ? 'Reason (optional)' : 'Why are you cancelling?'}
            reasons={dialog === 'decline' ? meta.exchange.declineReasons : meta.exchange.cancelReasons}
            value={reason}
            error={reasonError}
            onChange={(value) => {
              setReason(value)
              setReasonError(null)
            }}
          />
        )}
      </ConfirmDialog>
    </div>
  )
}

const DIALOGS: Record<
  DialogKind,
  { title: (name: string) => string; confirm: string; body: (name: string, exchange: Exchange) => string }
> = {
  decline: {
    title: () => 'Decline this request?',
    confirm: 'Decline request',
    body: (name) => `${name} will see that you declined, with the reason if you pick one. This can't be undone.`,
  },
  withdraw: {
    title: () => 'Withdraw your request?',
    confirm: 'Withdraw request',
    body: (name) => `${name} won't be able to accept it any more. You can send a new request later.`,
  },
  cancel: {
    title: () => 'Cancel this exchange?',
    confirm: 'Cancel exchange',
    body: (name) =>
      `${name} will see the reason you choose. Shared contact details are removed for both of you. This can't be undone.`,
  },
  start: {
    title: () => 'Mark it as handed over?',
    confirm: 'Yes, it was handed over',
    body: (name, exchange) =>
      exchange.listing.type === 'skill'
        ? `Do this once the session with ${name} has happened. Next, you both confirm it's done.`
        : `Do this once the item has changed hands. Next, you both confirm it's done.`,
  },
  confirm: {
    title: () => "Confirm it's done?",
    confirm: "Yes, it's done",
    body: (name, exchange) =>
      exchange.mode === 'give_away' && exchange.viewerRole === 'requester'
        ? 'This completes the exchange. Thank them in person!'
        : `The exchange completes when you and ${name} have both confirmed.`,
  },
}

// "You accepted. Agree where and when to meet." Both halves are the API's words: the newest
// event (viewer-aware text from /exchange-options) and nextStep.label. Null if there are no
// events (the caller's short message is used instead).
function statusLine(exchange: Exchange, meta: ExchangeMeta): string | null {
  const latest = exchange.events?.at(-1)
  if (!latest) return null
  return `${eventText(latest, exchange, meta.exchange)}. ${exchange.nextStep.label}`
}

// Extra words around the API's next step (the step itself and who acts come from the API).
function nextStepHelp(exchange: Exchange, otherName: string, timeZone: string): string {
  switch (exchange.nextStep.code) {
    case 'answer':
      return `Accepting lets you two plan a meeting. Nothing about you is shared by accepting.`
    case 'awaiting_answer':
      return `${otherName} will accept or decline. You can withdraw your request until then.`
    case 'plan_meeting':
      return `Suggest a public place and a time below, or wait for ${otherName}'s suggestion.`
    case 'confirm_meeting':
      return `${otherName} suggested a meeting. Check the plan below.`
    case 'awaiting_meeting_confirmation':
      return `${otherName} needs to confirm the plan you suggested.`
    case 'hand_over':
      return exchange.listing.type === 'skill'
        ? 'Meet as planned. After the session, mark it here.'
        : 'Meet as planned. Once the item changes hands, mark it here.'
    case 'confirm_done':
      return exchange.mode === 'give_away'
        ? "Confirm once you've received it."
        : `Confirm once everything is done. It completes when you've both confirmed.`
    case 'awaiting_confirmation':
      return `You've confirmed. It completes when ${otherName} confirms too.`
    case 'done':
      return exchange.endedAt ? `Completed on ${formatCampusDay(exchange.endedAt, timeZone)}.` : 'Completed.'
    default:
      return ''
  }
}

function NextStepCard({
  exchange,
  otherName,
  timeZone,
  busy,
  children,
}: {
  exchange: Exchange
  otherName: string
  timeZone: string
  busy: string | null
  children: ReactNode
}) {
  const { nextStep } = exchange
  const tone = nextStep.who === 'you' ? 'yours' : nextStep.who === 'them' ? 'theirs' : 'done'
  return (
    <section className={`card next-step next-step--${tone}`} aria-labelledby="next-heading" aria-busy={busy !== null}>
      <p className="eyebrow">
        {nextStep.who === 'you' ? 'Your move' : nextStep.who === 'them' ? `Waiting for ${otherName}` : "What's next"}
      </p>
      <h2 id="next-heading" className="next-step__title">
        {nextStep.label}
      </h2>
      <p className="muted">{nextStepHelp(exchange, otherName, timeZone)}</p>
      <div className="next-step__actions">{children}</div>
      <p className="small next-step__help">
        <Link to="/help">How an exchange works</Link>
      </p>
    </section>
  )
}

function ReasonPicker({
  legend,
  reasons,
  value,
  error,
  onChange,
}: {
  legend: string
  reasons: { value: string; label: string }[]
  value: string
  error: string | null
  onChange: (value: string) => void
}) {
  return (
    <fieldset className="reason-picker" aria-describedby={error ? 'reason-error' : undefined}>
      <legend className="field__label">{legend}</legend>
      {reasons.map((r) => (
        <label key={r.value} className="reason-picker__option">
          <input
            type="radio"
            name="reason"
            value={r.value}
            checked={value === r.value}
            onChange={() => onChange(r.value)}
          />
          {r.label}
        </label>
      ))}
      {error && (
        <p className="field__error" id="reason-error">
          <Icon name="alert" size={16} /> <span>{error}</span>
        </p>
      )}
    </fieldset>
  )
}

function RequestDetails({ exchange, meta }: { exchange: Exchange; meta: ExchangeMeta }) {
  const asker = exchange.viewerRole === 'requester' ? 'You' : personName(exchange.requester)
  return (
    <section className="card exchange-card" aria-labelledby="request-heading">
      <h2 id="request-heading" className="exchange-card__title">
        <Icon name="swap" size={20} /> The request
      </h2>
      <figure className="request-note">
        <figcaption className="request-note__label">{asker} wrote</figcaption>
        <blockquote>{exchange.note}</blockquote>
      </figure>
      <dl className="detail-list detail-list--compact">
        <div>
          <dt>Exchange</dt>
          <dd>
            <strong>{labelFor(meta.options.exchangeModes, exchange.mode)}</strong>
            <span className="muted">
              {' '}
              · {meta.options.exchangeModes.find((m) => m.value === exchange.mode)?.description}
            </span>
          </dd>
        </div>
        {exchange.returnDueOn && (
          <div>
            <dt>Return by</dt>
            <dd>
              <strong>{formatCampusDate(exchange.returnDueOn)}</strong>
            </dd>
          </div>
        )}
        {exchange.offeredListing && (
          <div>
            <dt>In return</dt>
            <dd>
              <Link to={`/listings/${exchange.offeredListing.id}`}>{exchange.offeredListing.title}</Link>
            </dd>
          </div>
        )}
      </dl>
    </section>
  )
}

function History({ exchange, meta }: { exchange: Exchange; meta: ExchangeMeta }) {
  const events: ExchangeEvent[] = exchange.events ?? []
  if (events.length === 0) return null
  const timeZone = meta.exchange.limits.meeting.timeZone
  return (
    <section className="card exchange-card" aria-labelledby="history-heading">
      <h2 id="history-heading" className="exchange-card__title">
        <Icon name="clock" size={20} /> History
      </h2>
      <ol className="timeline">
        {events.map((event) => (
          <li key={event.id} className="timeline__item">
            <span className="timeline__icon" aria-hidden="true">
              <Icon name={eventIcon(event.type)} size={14} />
            </span>
            <div>
              <p className="timeline__text">
                {eventText(event, exchange, meta.exchange)}
                {event.reason && <span className="muted"> · {event.reason.label}</span>}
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
