import { useState, type FormEvent } from 'react'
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

// M4g: swap a way to reach each other, by choice. MUTUAL REVEAL (decided by the API):
// you see their details only once you've both shared. Nothing is shared before
// acceptance, and contacts disappear when the exchange ends (a few days after completion).

interface ContactCardProps {
  exchange: Exchange
  meta: ExchangeMeta
  profile: MyProfile
  onUpdated: (exchange: Exchange, announcement: string) => void
}

export function ContactCard({ exchange, meta, profile, onUpdated }: ContactCardProps) {
  const contacts = exchange.contacts
  const { viewerCan } = exchange
  const [editing, setEditing] = useState(false)
  const [confirmStop, setConfirmStop] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [error, setError] = useState<string | null>(null)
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

      <div className="contact-block">
        <h3 className="contact-block__title">You</h3>
        {showForm ? (
          <ShareForm
            exchange={exchange}
            profile={profile}
            current={contacts.mine}
            otherName={other}
            onCancel={contacts.mine ? () => setEditing(false) : undefined}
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

function ContactLinks({ contacts, mine = false }: { contacts: SharedContacts; mine?: boolean }) {
  return (
    <ul className="contact-links">
      {contacts.whatsapp && (
        <li>
          <a href={contacts.whatsapp.url} target="_blank" rel="noreferrer noopener" className="contact-link">
            <span className="contact-link__label">WhatsApp</span>
            <span className="contact-link__value">{contacts.whatsapp.display}</span>
            {!mine && <Icon name="arrowRight" size={16} />}
          </a>
        </li>
      )}
      {contacts.instagram && (
        <li>
          <a href={contacts.instagram.url} target="_blank" rel="noreferrer noopener" className="contact-link">
            <span className="contact-link__label">Instagram</span>
            <span className="contact-link__value">{contacts.instagram.display}</span>
            {!mine && <Icon name="arrowRight" size={16} />}
          </a>
        </li>
      )}
      {contacts.email && (
        <li>
          <a href={contacts.email.url} className="contact-link">
            <span className="contact-link__label">University email</span>
            <span className="contact-link__value">{displayEmail(contacts.email.address)}</span>
            {!mine && <Icon name="arrowRight" size={16} />}
          </a>
        </li>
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
  onCancel,
  onSaved,
}: {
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
        <button type="submit" className="button" disabled={saving}>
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
