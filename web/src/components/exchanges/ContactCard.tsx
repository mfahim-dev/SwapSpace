import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ApiError } from '../../api/client'
import { removeContact, shareContact, type Exchange, type SharedContacts } from '../../api/exchanges'
import { validationIssues, type MyProfile } from '../../api/me'
import { displayEmail } from '../../lib/displayEmail'
import { formatCampusMoment } from '../../lib/campusTime'
import { errorMessage } from '../../lib/errorMessage'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { Alert, Spinner } from '../ui/Feedback'
import { CheckboxField, TextField } from '../ui/FormFields'
import { Icon } from '../ui/Icon'
import { otherPerson, personName, type ExchangeMeta } from './exchangeText'
import { PHONE_QUERY, useMediaQuery } from '../../lib/useMediaQuery'

// M4g: swap a way to reach each other, by choice. MUTUAL REVEAL (decided by the API):
// you see their details only once you've both shared. Nothing is shared before
// acceptance, and contacts disappear when the exchange ends (a few days after completion).

interface ContactCardProps {
  exchange: Exchange
  meta: ExchangeMeta
  profile: MyProfile
  onUpdated: (exchange: Exchange, announcement: string) => void
  primaryElsewhere?: boolean // the "Your move" card has the screen's primary button
}

export function ContactCard({ exchange, meta, profile, onUpdated, primaryElsewhere = false }: ContactCardProps) {
  const contacts = exchange.contacts
  const { viewerCan } = exchange
  const [editing, setEditing] = useState(false)
  const [confirmStop, setConfirmStop] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Phones: the share form starts folded behind one button (it was most of the page).
  const phone = useMediaQuery(PHONE_QUERY)
  const [opened, setOpened] = useState(false)
  const youRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (opened) youRef.current?.querySelector<HTMLInputElement>('input')?.focus()
  }, [opened])
  const other = personName(otherPerson(exchange))
  const timeZone = meta.exchange.limits.meeting.timeZone

  const canShare = viewerCan.shareContact
  const visible = contacts && (canShare || contacts.mine || contacts.theirs)
  if (!contacts || !visible) return null

  async function stop() {
    setStopping(true)
    setError(null)
    try {
      onUpdated(await removeContact(exchange.id), 'You stopped sharing your contact details.')
      setConfirmStop(false)
    } catch (err) {
      setConfirmStop(false)
      setError(errorMessage(err))
    } finally {
      setStopping(false)
    }
  }

  const showForm = canShare && (editing || !contacts.mine)
  const folded = showForm && phone && !contacts.mine && !opened

  return (
    <section className="card exchange-card" aria-labelledby="contact-heading">
      <div className="exchange-card__head">
        <h2 id="contact-heading" className="exchange-card__title">
          <Icon name="user" size={20} /> Contact details
        </h2>
        <span className="small muted">
          <Icon name="lock" size={14} /> Private to you two
        </span>
      </div>

      {error && (
        <Alert tone="error" title="That didn't work">
          <p>{error}</p>
        </Alert>
      )}

      {/* Theirs first: it's what you came for. */}
      <div className="contact-block">
        <h3 className="contact-block__title">{other}</h3>
        {contacts.theirs ? (
          <ContactLinks contacts={contacts.theirs} />
        ) : contacts.theirsShared ? (
          <p className="contact-block__waiting">
            <Icon name="lock" size={16} /> {other} has shared a way to reach them. Share yours to see it.
          </p>
        ) : (
          <p className="muted">
            Hasn't shared anything yet.{' '}
            {contacts.mine ? "You'll see their details here once they do." : 'You can share yours first.'}
          </p>
        )}
      </div>

      <div className="contact-block" ref={youRef}>
        <h3 className="contact-block__title">You</h3>
        {folded ? (
          <>
            <p className="muted">Share a way to reach you. {other} sees it only after sharing theirs too.</p>
            <div className="exchange-card__actions">
              <button type="button" className="button button--secondary button--sm" onClick={() => setOpened(true)}>
                Share my contact details
              </button>
            </div>
          </>
        ) : showForm ? (
          <ShareForm
            exchange={exchange}
            profile={profile}
            current={contacts.mine}
            otherName={other}
            quiet={primaryElsewhere && !contacts.mine}
            onCancel={contacts.mine ? () => setEditing(false) : phone ? () => setOpened(false) : undefined}
            onSaved={(updated) => {
              setEditing(false)
              onUpdated(
                updated,
                updated.contacts?.theirs
                  ? `Shared. You can now see ${other}'s details.`
                  : 'Your contact details are shared.',
              )
            }}
          />
        ) : contacts.mine ? (
          <>
            <ContactLinks contacts={contacts.mine} mine />
            {canShare && (
              <div className="exchange-card__actions">
                <button type="button" className="button button--secondary button--sm" onClick={() => setEditing(true)}>
                  Change
                </button>
                {viewerCan.removeContact && (
                  <button
                    type="button"
                    className="button button--ghost button--sm"
                    onClick={() => setConfirmStop(true)}
                  >
                    Stop sharing
                  </button>
                )}
              </div>
            )}
          </>
        ) : (
          <p className="muted">You didn't share anything.</p>
        )}
      </div>

      <p className="small muted contact-note">
        {contacts.visibleUntil
          ? `These details disappear on ${formatCampusMoment(contacts.visibleUntil, timeZone)}.`
          : `These details disappear if the exchange is cancelled, and ${meta.exchange.limits.contactVisibleDaysAfterCompletion} days after it's completed.`}
      </p>

      <ConfirmDialog
        open={confirmStop}
        title="Stop sharing your contact details?"
        confirmLabel="Stop sharing"
        busyLabel="Stopping…"
        busy={stopping}
        onConfirm={() => void stop()}
        onCancel={() => setConfirmStop(false)}
      >
        <p>
          {other} won't see them on SwapSpace any more. Anything they already saved, like your number in their phone,
          stays with them.
        </p>
      </ConfirmDialog>
    </section>
  )
}

// Defense-in-depth: only ever turn a server-supplied URL into a real link when its scheme is
// one we expect (https for wa.me/instagram, mailto for email). The API already builds these
// from CHECK-constrained values, but this makes a future regression that emitted a
// "javascript:"/"data:" URL harmless — it would render as plain text, never a clickable href.
function safeHref(url: string): string | null {
  try {
    const scheme = new URL(url).protocol
    return scheme === 'https:' || scheme === 'mailto:' ? url : null
  } catch {
    return null
  }
}

function ContactLink({
  label,
  value,
  url,
  external,
  showArrow,
}: {
  label: string
  value: string
  url: string
  external: boolean
  showArrow: boolean
}) {
  const href = safeHref(url)
  const body = (
    <>
      <span className="contact-link__label">{label}</span>
      <span className="contact-link__value">{value}</span>
      {href && showArrow && <Icon name="arrowRight" size={16} />}
    </>
  )
  return (
    <li>
      {href ? (
        <a href={href} className="contact-link" {...(external ? { target: '_blank', rel: 'noreferrer noopener' } : {})}>
          {body}
        </a>
      ) : (
        // Unexpected scheme: show it as plain, non-clickable text.
        <span className="contact-link">{body}</span>
      )}
    </li>
  )
}

function ContactLinks({ contacts, mine = false }: { contacts: SharedContacts; mine?: boolean }) {
  return (
    <ul className="contact-links">
      {contacts.whatsapp && (
        <ContactLink
          label="WhatsApp"
          value={contacts.whatsapp.display}
          url={contacts.whatsapp.url}
          external
          showArrow={!mine}
        />
      )}
      {contacts.instagram && (
        <ContactLink
          label="Instagram"
          value={contacts.instagram.display}
          url={contacts.instagram.url}
          external
          showArrow={!mine}
        />
      )}
      {contacts.email && (
        <ContactLink
          label="University email"
          value={displayEmail(contacts.email.address)}
          url={contacts.email.url}
          external={false}
          showArrow={!mine}
        />
      )}
    </ul>
  )
}

type Field = 'whatsapp' | 'instagram'

function ShareForm({
  exchange,
  profile,
  current,
  otherName,
  quiet = false,
  onCancel,
  onSaved,
}: {
  quiet?: boolean // shown by default under a "Your move" card: a secondary button
  exchange: Exchange
  profile: MyProfile
  current: SharedContacts | null
  otherName: string
  onCancel?: () => void
  onSaved: (exchange: Exchange) => void
}) {
  const saved = profile.savedContacts
  const [whatsapp, setWhatsapp] = useState(current?.whatsapp?.display ?? saved?.whatsapp?.display ?? '')
  const [instagram, setInstagram] = useState(current?.instagram?.display ?? saved?.instagram?.display ?? '')
  const [uniEmail, setUniEmail] = useState(Boolean(current?.email))
  const [remember, setRemember] = useState(false)
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({})
  const [problem, setProblem] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!whatsapp.trim() && !instagram.trim() && !uniEmail) {
      setProblem('Fill in at least one: WhatsApp, Instagram or your university email.')
      return
    }
    setSaving(true)
    setErrors({})
    setProblem(null)
    try {
      onSaved(
        await shareContact(exchange.id, {
          ...(whatsapp.trim() ? { whatsapp: whatsapp.trim() } : {}),
          ...(instagram.trim() ? { instagram: instagram.trim() } : {}),
          uniEmail,
          ...(remember ? { saveToProfile: true } : {}),
        }),
      )
    } catch (err) {
      setSaving(false)
      if (err instanceof ApiError && err.code === 'VALIDATION_ERROR') {
        const next: Partial<Record<Field, string>> = {}
        const other: string[] = []
        for (const issue of validationIssues(err.details)) {
          if (issue.field === 'whatsapp' || issue.field === 'instagram') next[issue.field] ??= issue.message
          else other.push(issue.message)
        }
        setErrors(next)
        if (other.length) setProblem(other.join(' '))
        return
      }
      setProblem(errorMessage(err))
    }
  }

  return (
    <form className="contact-form" onSubmit={save} noValidate>
      <p className="small muted">
        Fill in any you like. {otherName} sees them only after sharing theirs too, and only for this exchange.
      </p>
      {problem && (
        <Alert tone="error">
          <p>{problem}</p>
        </Alert>
      )}
      <div className="contact-form__fields">
        <TextField
          label="WhatsApp number"
          inputMode="tel"
          autoComplete="tel"
          placeholder="0312 3456789"
          value={whatsapp}
          error={errors.whatsapp}
          onChange={(event) => {
            setWhatsapp(event.target.value)
            setErrors((e) => ({ ...e, whatsapp: undefined }))
          }}
        />
        <TextField
          label="Instagram"
          autoComplete="off"
          placeholder="@your.handle"
          value={instagram}
          error={errors.instagram}
          onChange={(event) => {
            setInstagram(event.target.value)
            setErrors((e) => ({ ...e, instagram: undefined }))
          }}
        />
      </div>
      <CheckboxField
        label={
          <>
            Share my university email <span className="muted">({displayEmail(profile.email)})</span>
          </>
        }
        checked={uniEmail}
        onChange={(event) => setUniEmail(event.target.checked)}
      />
      {(whatsapp.trim() || instagram.trim()) && (
        <CheckboxField
          label="Remember my WhatsApp and Instagram to fill this in next time (kept private)"
          checked={remember}
          onChange={(event) => setRemember(event.target.checked)}
        />
      )}
      <div className="exchange-card__actions">
        <button type="submit" className={quiet ? 'button button--secondary' : 'button'} disabled={saving}>
          {saving ? (
            <>
              <Spinner /> Sharing…
            </>
          ) : current ? (
            'Save'
          ) : (
            'Share with ' + otherName
          )}
        </button>
        {onCancel && (
          <button type="button" className="button button--ghost" onClick={onCancel} disabled={saving}>
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}
