import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from '../../api/client'
import { createExchange } from '../../api/exchanges'
import { getListing, getMyListings, labelFor, type Listing } from '../../api/listings'
import { validationIssues, type MyProfile } from '../../api/me'
import { RequireSignedIn } from '../../auth/RequireSignedIn'
import { ExchangeMetaGate } from '../../components/exchanges/exchangeDisplay'
import { type ExchangeMeta } from '../../components/exchanges/exchangeText'
import { typeIcon } from '../../components/listings/listingDisplay'
import { ChoiceGroup } from '../../components/ui/ChoiceGroup'
import { Counter } from '../../components/ui/Counter'
import { DatePicker } from '../../components/ui/DatePicker'
import { Alert, LoadingScreen, Spinner } from '../../components/ui/Feedback'
import { TextAreaField } from '../../components/ui/FormFields'
import { Icon } from '../../components/ui/Icon'
import { FirstTimeHint } from '../../components/ui/FirstTimeHint'
import { missingForProfile } from '../../lib/profileComplete'
import { EmptyState, ErrorState } from '../../components/ui/StateMessage'
import { addDays, campusToday } from '../../lib/campusTime'
import { useDocumentTitle } from '../../lib/useDocumentTitle'
import { useLoader } from '../../lib/useLoader'
import { Avatar } from '../../components/ui/Avatar'

// EXC-01: ask the owner for one of their listings. Nothing about either student is shared
// by sending it; the owner sees the note and decides.

export function RequestExchangePage() {
  return (
    <RequireSignedIn>
      {(profile) => <ExchangeMetaGate>{(meta) => <RequestLoader meta={meta} profile={profile} />}</ExchangeMetaGate>}
    </RequireSignedIn>
  )
}

function RequestLoader({ meta, profile }: { meta: ExchangeMeta; profile: MyProfile }) {
  const { id = '' } = useParams()
  // The listing, plus my active listings (to offer one in a swap or skill exchange).
  const { state, reload } = useLoader(`request:${id}`, () =>
    Promise.all([getListing(id), getMyListings({ status: 'active' })]).then(([listing, mine]) => ({
      listing,
      mine: mine.items,
    })),
  )
  useDocumentTitle(state.status === 'ready' ? `Request: ${state.data.listing.title}` : 'Request')

  if (state.status === 'loading') return <LoadingScreen message="Loading…" />
  if (state.status === 'error') {
    return (
      <div className="container page">
        {state.error instanceof ApiError && state.error.status === 404 ? (
          <EmptyState
            icon="tag"
            title="This listing isn't available"
            action={
              <Link to="/listings" className="button button--secondary">
                Browse listings
              </Link>
            }
          >
            It may have been archived by its owner, or the link is wrong.
          </EmptyState>
        ) : (
          <ErrorState title="We couldn't load this listing" error={state.error} onRetry={reload} />
        )}
      </div>
    )
  }

  const { listing, mine } = state.data
  if (listing.owner.id === profile.id || listing.status !== 'active') {
    return (
      <div className="container page">
        <EmptyState
          icon="tag"
          title={listing.owner.id === profile.id ? 'This is your own listing' : 'This listing is archived'}
          action={
            <Link to={`/listings/${listing.id}`} className="button button--secondary">
              Back to the listing
            </Link>
          }
        >
          {listing.owner.id === profile.id
            ? 'Other students send requests for it. You can follow them on your Exchanges page.'
            : "It can't receive new requests."}
        </EmptyState>
      </div>
    )
  }
  return <RequestForm meta={meta} profile={profile} listing={listing} mine={mine} />
}

type Field = 'mode' | 'offeredListingId' | 'returnDueOn' | 'note'
type Errors = Partial<Record<Field, string>>
const FIELDS: Field[] = ['mode', 'offeredListingId', 'returnDueOn', 'note']

interface RequestFormProps {
  meta: ExchangeMeta
  profile: MyProfile
  listing: Listing
  mine: Listing[]
}

function RequestForm({ meta, profile, listing, mine }: RequestFormProps) {
  const navigate = useNavigate()
  const { options } = meta
  const limits = meta.exchange.limits
  const timeZone = limits.meeting.timeZone
  const ownerName = listing.owner.displayName ?? 'the owner'

  const [mode, setMode] = useState(listing.exchangeModes.length === 1 ? listing.exchangeModes[0]! : '')
  const [offeredListingId, setOffered] = useState('')
  const [returnDueOn, setReturnDueOn] = useState('')
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [problem, setProblem] = useState<ReactNode>(null)
  const [sending, setSending] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const nameNoticeRef = useRef<HTMLDivElement>(null)
  const focusFirstError = useRef(false)

  useEffect(() => {
    if (!focusFirstError.current) return
    focusFirstError.current = false
    formRef.current
      ?.querySelector<HTMLElement>('[aria-invalid="true"], fieldset[data-invalid] input, .alert-focus')
      ?.focus()
  }, [errors, problem])

  // What I can offer in return: listings whose TYPE allows this mode (rules from the API's
  // /listing-options), e.g. a swap needs an item or notes, a skill exchange anything.
  const offerable = mine.filter((item) =>
    options.types.find((type) => type.value === item.type)?.allowedExchangeModes.includes(mode),
  )
  const asksForOffer = mode === 'swap' || mode === 'skill_exchange'
  const offerRequired = mode === 'swap'
  const today = campusToday(timeZone)

  function clear(field: Field) {
    setErrors((current) => ({ ...current, [field]: undefined }))
    setProblem(null)
  }

  function missing(): Errors {
    const found: Errors = {}
    if (!mode) found.mode = "Choose how you'd like to exchange"
    if (offerRequired && !offeredListingId) found.offeredListingId = 'Choose one of your listings to offer in return'
    if (mode === 'lend' && !returnDueOn) found.returnDueOn = "Choose the date you'll return it by"
    if (note.trim().length < limits.note.min) {
      found.note = `Add a short note (at least ${limits.note.min} characters): what you need it for and when you're free`
    }
    return found
  }

  async function send(event: FormEvent) {
    event.preventDefault()
    if (sending) return
    // Checked before sending (DESIGN.md §7.4): point at the notice instead of a failed submit.
    // The API still enforces it (409 PROFILE_INCOMPLETE).
    if (missingForProfile(profile)) {
      nameNoticeRef.current?.focus()
      return
    }
    const found = missing()
    if (Object.keys(found).length > 0) {
      focusFirstError.current = true
      setErrors(found)
      return
    }
    setSending(true)
    setProblem(null)
    try {
      const created = await createExchange({
        listingId: listing.id,
        mode,
        note: note.trim(),
        ...(asksForOffer && offeredListingId ? { offeredListingId } : {}),
        ...(mode === 'lend' ? { returnDueOn } : {}),
      })
      navigate(`/exchanges/${created.id}`, { state: { flash: 'sent' } })
    } catch (err) {
      setSending(false)
      focusFirstError.current = true
      if (err instanceof ApiError && err.code === 'VALIDATION_ERROR') {
        const fieldErrors: Errors = {}
        const other: string[] = []
        for (const issue of validationIssues(err.details)) {
          const name = issue.field as Field | null
          if (name && FIELDS.includes(name)) fieldErrors[name] ??= issue.message
          else other.push(issue.message)
        }
        setErrors(fieldErrors)
        if (other.length > 0) setProblem(other.join(' '))
        return
      }
      setProblem(problemFor(err))
    }
  }

  const modeChoices = listing.exchangeModes.map((value) => ({
    value,
    label: labelFor(options.exchangeModes, value),
    description: options.exchangeModes.find((m) => m.value === value)?.description,
  }))

  return (
    <div className="container page">
      <Link to={`/listings/${listing.id}`} className="back-link">
        <Icon name="arrowLeft" size={16} />
        Back to the listing
      </Link>
      <div className="page-header">
        <h1>Request this {listing.type === 'skill' ? 'help' : 'item'}</h1>
        <p className="muted">
          {ownerName} reads your note and accepts or declines. Nothing else about you is shared.{' '}
          <Link to="/help">How an exchange works</Link>
        </p>
      </div>

      <FirstTimeHint id="request" title="Your first request?">
        <p>
          Sending it doesn't commit you to anything. If {ownerName} accepts, you'll agree a campus spot and a time
          together, and you can still cancel before the handover.
        </p>
      </FirstTimeHint>

      {missingForProfile(profile) && (
        <div ref={nameNoticeRef} tabIndex={-1} className="alert-focus">
          <Alert tone="warning" title={`Add ${missingForProfile(profile)} first`}>
            <p>
              {ownerName} decides based on who's asking, so requests show your name and campus.{' '}
              <Link to="/profile">Set up your profile</Link>
            </p>
          </Alert>
        </div>
      )}

      <div className="editor-layout">
        <form ref={formRef} className="form card" onSubmit={send} noValidate>
          {problem && (
            <div tabIndex={-1} className="alert-focus">
              <Alert tone="error" title="Your request wasn't sent">
                <p>{problem}</p>
              </Alert>
            </div>
          )}

          {modeChoices.length > 1 ? (
            <ChoiceGroup
              legend="How would you like to exchange?"
              name="mode"
              variant="cards"
              choices={modeChoices}
              value={mode}
              error={errors.mode}
              onChange={(value) => {
                setMode(value)
                setOffered('')
                clear('mode')
              }}
            />
          ) : (
            <div className="field">
              <span className="field__label">Exchange</span>
              <p className="locked-value">
                <strong>{modeChoices[0]?.label}</strong>
                {modeChoices[0]?.description && <span className="muted"> · {modeChoices[0].description}</span>}
              </p>
            </div>
          )}

          {asksForOffer &&
            (offerable.length > 0 ? (
              <ChoiceGroup
                legend={
                  offerRequired ? 'What will you give in return?' : 'Offer one of your posts in return (optional)'
                }
                hint={
                  offerRequired
                    ? `${ownerName} sees it with your request.`
                    : 'For example, help with a subject you know. You can also just describe it in your note.'
                }
                name="offeredListingId"
                variant="cards"
                choices={[
                  ...(offerRequired ? [] : [{ value: '', label: 'Nothing specific', icon: 'x' as const }]),
                  ...offerable.map((item) => ({
                    value: item.id,
                    label: item.title,
                    description: labelFor(options.types, item.type),
                    icon: typeIcon(item.type),
                  })),
                ]}
                value={offeredListingId}
                error={errors.offeredListingId}
                onChange={(value) => {
                  setOffered(value)
                  clear('offeredListingId')
                }}
              />
            ) : offerRequired ? (
              <Alert tone="info" title="A swap needs something of yours">
                <p>
                  You don't have an active item or notes listing to offer.{' '}
                  <Link to="/listings/new">Post one first</Link>
                  {modeChoices.length > 1 ? ', or choose another way to exchange.' : '.'}
                </p>
              </Alert>
            ) : null)}

          {mode === 'lend' && (
            <DatePicker
              label="Return it by"
              hint={`Up to ${limits.lendMaxDays} days from today. You can agree a different date with ${ownerName} later.`}
              value={returnDueOn}
              min={addDays(today, 1)}
              today={today}
              max={addDays(today, limits.lendMaxDays)}
              error={errors.returnDueOn}
              onChange={(value) => {
                setReturnDueOn(value)
                clear('returnDueOn')
              }}
            />
          )}

          <TextAreaField
            label={`Note to ${ownerName}`}
            hint="What you need it for, and when you're usually free. Don't add phone numbers: you can share contacts safely after they accept."
            rows={5}
            value={note}
            maxLength={limits.note.max + 50}
            error={errors.note}
            aside={<Counter length={note.trim().length} limit={limits.note.max} />}
            onChange={(event) => {
              setNote(event.target.value)
              clear('note')
            }}
          />

          <div className="form-actions">
            <button type="submit" className="button button--lg" disabled={sending}>
              {sending ? (
                <>
                  <Spinner /> Sending…
                </>
              ) : (
                <>
                  <Icon name="swap" size={18} />
                  Send request
                </>
              )}
            </button>
            <Link to={`/listings/${listing.id}`} className="button button--ghost button--lg">
              Cancel
            </Link>
          </div>
        </form>

        <aside className="editor-aside" aria-labelledby="request-about-heading">
          <h2 id="request-about-heading" className="editor-aside__label">
            You're asking for
          </h2>
          <div className="card request-summary">
            <span className={`type-pill type-pill--${listing.type}`}>
              <Icon name={typeIcon(listing.type)} size={14} />
              {labelFor(options.types, listing.type)}
            </span>
            <p className="request-summary__title">{listing.title}</p>
            <p className="request-summary__owner">
              <Avatar name={listing.owner.displayName} fallback={'S'} photoUrl={listing.owner.photoUrl} size="sm" />
              {listing.owner.displayName ?? 'SwapSpace member'}
            </p>
          </div>
          <h2 className="editor-aside__label">What happens next</h2>
          <ol className="next-list">
            <li>{ownerName} accepts or declines. You can withdraw until then.</li>
            <li>If accepted, you agree a time and a public place on campus.</li>
            <li>Contacts stay private unless you both choose to share them.</li>
          </ol>
        </aside>
      </div>
    </div>
  )
}

// Clear words for the API's "you can't do that now" answers.
function problemFor(err: unknown): ReactNode {
  if (!(err instanceof ApiError)) return 'Something went wrong. Please try again.'
  switch (err.code) {
    case 'PROFILE_INCOMPLETE':
      return (
        <>
          {err.message}. <Link to="/profile">Go to your profile</Link>
        </>
      )
    case 'REQUEST_ALREADY_OPEN': {
      const existing = (err.details as { exchangeRequestId?: string | null } | null)?.exchangeRequestId
      return (
        <>
          You already have an open request for this listing.{' '}
          <Link to={existing ? `/exchanges/${existing}` : '/exchanges'}>Open it</Link>
        </>
      )
    }
    case 'TOO_MANY_PENDING':
      return (
        <>
          {err.message} <Link to="/exchanges?role=sent">See your requests</Link>
        </>
      )
    default:
      return err.message
  }
}
