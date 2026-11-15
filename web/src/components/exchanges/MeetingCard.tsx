import { useEffect, useState, type FormEvent } from 'react'
import { ApiError } from '../../api/client'
import {
  confirmMeeting,
  getCampusSpots,
  proposeMeeting,
  type CampusSpot,
  type Exchange,
  type MeetingInput,
} from '../../api/exchanges'
import { validationIssues } from '../../api/me'
import {
  addDays,
  campusClockOf,
  campusDateOf,
  campusDateTime,
  campusToday,
  clockSteps,
  formatCampusDate,
  formatCampusDateLong,
} from '../../lib/campusTime'
import { errorMessage } from '../../lib/errorMessage'
import { ChoiceGroup } from '../ui/ChoiceGroup'
import { DatePicker } from '../ui/DatePicker'
import { Alert, Spinner } from '../ui/Feedback'
import { Icon } from '../ui/Icon'
import { SelectMenu } from '../ui/SelectMenu'
import { personName, otherPerson, type ExchangeMeta } from './exchangeText'

// M4e: where and when to meet. Either side suggests a plan; the OTHER side confirms it
// (the API decides who may do what: viewerCan.proposeMeeting / confirmMeeting).
// Changing a plan clears its confirmation, so nobody turns up to a time they never agreed.

interface MeetingCardProps {
  exchange: Exchange
  meta: ExchangeMeta
  onUpdated: (exchange: Exchange, announcement: string) => void
  onStale: () => void // the plan changed under us: reload the exchange
  // The "Your move" card already shows the screen's primary button, so these are secondary
  // (one primary action per screen, DESIGN.md §6.1). A form opened on purpose keeps its own.
  primaryElsewhere?: boolean
}

export function MeetingCard({ exchange, meta, onUpdated, onStale, primaryElsewhere = false }: MeetingCardProps) {
  const actionClass = primaryElsewhere ? 'button button--secondary' : 'button'
  const { meeting, viewerCan } = exchange
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const other = personName(otherPerson(exchange))
  const timeZone = meta.exchange.limits.meeting.timeZone
  const formatLabel = (value: string) => meta.exchange.meetingFormats.find((f) => f.value === value)?.label ?? value

  // Only while it can still be planned, or once there's a plan to show.
  if (!meeting && !viewerCan.proposeMeeting) return null

  async function confirm() {
    if (!meeting) return
    setBusy(true)
    setError(null)
    try {
      onUpdated(await confirmMeeting(exchange.id, meeting.proposedAt), 'Meeting confirmed.')
    } catch (err) {
      setError(errorMessage(err))
      if (err instanceof ApiError && err.code === 'MEETING_CHANGED') onStale()
    } finally {
      setBusy(false)
    }
  }

  const mine = meeting?.proposedBy === exchange.viewerRole
  const confirmed = Boolean(meeting?.confirmedAt)

  return (
    <section className="card exchange-card" aria-labelledby="meeting-heading">
      <div className="exchange-card__head">
        <h2 id="meeting-heading" className="exchange-card__title">
          <Icon name="calendar" size={20} /> Meeting
        </h2>
        {meeting && (
          <span className={`badge badge--${confirmed ? 'success' : 'warning'}`}>
            <span className="badge__dot" />
            {confirmed ? 'Confirmed' : 'Not confirmed yet'}
          </span>
        )}
      </div>

      {/* Only the allowed time window here; the safety advice lives once, in "Meeting safely". */}
      <p className="small muted meeting-safety">
        <Icon name="clock" size={16} /> In person: between {meta.exchange.limits.meeting.earliestStart} and{' '}
        {meta.exchange.limits.meeting.latestStart}, campus time.
      </p>

      {error && (
        <Alert tone="error" title="That didn't work">
          <p>{error}</p>
        </Alert>
      )}

      {editing ? (
        <MeetingEditor
          exchange={exchange}
          meta={meta}
          onCancel={() => setEditing(false)}
          onSaved={(updated) => {
            setEditing(false)
            onUpdated(updated, `Meeting suggested. ${other} needs to confirm it.`)
          }}
        />
      ) : meeting ? (
        <>
          <dl className="meeting-plan">
            <div>
              <dt>Where</dt>
              <dd>
                {meeting.spot ? (
                  <>
                    <strong>{meeting.spot.name}</strong>
                    {meeting.spot.description && <span className="muted"> · {meeting.spot.description}</span>}
                  </>
                ) : (
                  <strong>{formatLabel(meeting.format)}</strong>
                )}
              </dd>
            </div>
            <div>
              <dt>When</dt>
              <dd>
                {meeting.startsAt ? (
                  <strong>
                    {formatCampusDateLong(campusDateOf(meeting.startsAt, timeZone))},{' '}
                    {campusClockOf(meeting.startsAt, timeZone)}
                  </strong>
                ) : (
                  <span className="muted">Not set: arrange it between you</span>
                )}
              </dd>
            </div>
          </dl>
          <p className="small muted">
            {confirmed
              ? 'You both agreed this plan.'
              : mine
                ? `You suggested this. Waiting for ${other} to confirm.`
                : `${other} suggested this. Confirm it if it works for you, or suggest something else.`}
          </p>
          {(viewerCan.confirmMeeting || viewerCan.proposeMeeting) && (
            <div className="exchange-card__actions">
              {viewerCan.confirmMeeting && (
                <button type="button" className={actionClass} onClick={() => void confirm()} disabled={busy}>
                  {busy ? (
                    <>
                      <Spinner /> Confirming…
                    </>
                  ) : (
                    <>
                      <Icon name="check" size={18} /> Confirm this meeting
                    </>
                  )}
                </button>
              )}
              {viewerCan.proposeMeeting && (
                <button
                  type="button"
                  className="button button--secondary"
                  onClick={() => setEditing(true)}
                  disabled={busy}
                >
                  {viewerCan.confirmMeeting ? 'Suggest something else' : 'Change the plan'}
                </button>
              )}
            </div>
          )}
        </>
      ) : (
        <>
          <p className="muted">No plan yet. Suggest a public place on campus and a time; {other} confirms it.</p>
          <div className="exchange-card__actions">
            <button type="button" className={actionClass} onClick={() => setEditing(true)}>
              <Icon name="calendar" size={18} /> Suggest a time and place
            </button>
          </div>
        </>
      )}
    </section>
  )
}

type Field = 'format' | 'spotId' | 'date' | 'time'

function MeetingEditor({
  exchange,
  meta,
  onCancel,
  onSaved,
}: {
  exchange: Exchange
  meta: ExchangeMeta
  onCancel: () => void
  onSaved: (exchange: Exchange) => void
}) {
  const limits = meta.exchange.limits.meeting
  const timeZone = limits.timeZone
  const current = exchange.meeting
  const [spots, setSpots] = useState<CampusSpot[] | null>(null)
  const [spotsError, setSpotsError] = useState<string | null>(null)
  const [format, setFormat] = useState(current?.format ?? '')
  const [spotId, setSpotId] = useState(current?.spot?.id ?? '')
  const [date, setDate] = useState(current?.startsAt ? campusDateOf(current.startsAt, timeZone) : '')
  const [time, setTime] = useState(current?.startsAt ? campusClockOf(current.startsAt, timeZone) : '')
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({})
  const [problem, setProblem] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let live = true
    getCampusSpots().then(
      (result) => live && setSpots(result.items),
      (err: unknown) => live && setSpotsError(errorMessage(err)),
    )
    return () => {
      live = false
    }
  }, [])

  const inPerson = format === 'in_person'
  const today = campusToday(timeZone)
  // A loan's handover happens before the item is due back (the API checks it too).
  const lastDay = exchange.returnDueOn
    ? [addDays(today, limits.maxDaysAhead), addDays(exchange.returnDueOn, -1)].sort()[0]!
    : addDays(today, limits.maxDaysAhead)
  // In person: campus hours. Online: any quarter hour. Today: only times still ahead.
  const [nowClock] = useState(() => campusClockOf(new Date(), timeZone)) // when the editor opened
  const times = clockSteps(
    inPerson ? limits.earliestStart : '00:00',
    inPerson ? limits.latestStart : '23:45',
    limits.stepMinutes,
  ).filter((clock) => date !== today || clock > nowClock)
  const timeOk = !time || times.includes(time)

  function update(field: Field) {
    setErrors((e) => ({ ...e, [field]: undefined }))
    setProblem(null)
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    const found: Partial<Record<Field, string>> = {}
    if (!format) found.format = 'Choose in person or online'
    if (inPerson && !spotId) found.spotId = 'Choose a campus meeting place'
    if (inPerson || date || time) {
      if (!date) found.date = 'Choose a day'
      if (!time || !timeOk) found.time = 'Choose a time'
    }
    if (Object.keys(found).length > 0) {
      setErrors(found)
      return
    }
    const input: MeetingInput = {
      format,
      ...(inPerson ? { spotId } : {}),
      ...(date && time ? { startsAt: campusDateTime(date, time, timeZone) } : {}),
    }
    setSaving(true)
    try {
      onSaved(await proposeMeeting(exchange.id, input))
    } catch (err) {
      setSaving(false)
      if (err instanceof ApiError && err.code === 'VALIDATION_ERROR') {
        const next: Partial<Record<Field, string>> = {}
        const other: string[] = []
        for (const issue of validationIssues(err.details)) {
          if (issue.field === 'format' || issue.field === 'spotId') next[issue.field] ??= issue.message
          else if (issue.field === 'startsAt') next.time ??= issue.message
          else other.push(issue.message)
        }
        setErrors(next)
        if (other.length) setProblem(other.join(' '))
        return
      }
      setProblem(errorMessage(err))
    }
  }

  const noSpots = spots !== null && spots.length === 0

  return (
    <form className="meeting-editor" onSubmit={save} noValidate>
      {problem && (
        <Alert tone="error" title="The plan wasn't saved">
          <p>{problem}</p>
        </Alert>
      )}
      <ChoiceGroup
        legend="How will you meet?"
        name="meeting-format"
        variant="cards"
        choices={meta.exchange.meetingFormats.map((f) => ({
          value: f.value,
          label: f.label,
          description: f.description,
          icon: f.value === 'in_person' ? 'mapPin' : 'users',
        }))}
        value={format}
        error={errors.format}
        onChange={(value) => {
          setFormat(value)
          update('format')
        }}
      />

      {inPerson &&
        (spotsError ? (
          <Alert tone="error" title="Couldn't load the meeting places">
            <p>{spotsError}</p>
          </Alert>
        ) : spots === null ? (
          <p className="loading-inline" role="status">
            <Spinner /> Loading meeting places…
          </p>
        ) : noSpots ? (
          <Alert tone="info" title="No campus meeting places yet">
            <p>The admins haven't added any public meeting places yet. Choose online for now.</p>
          </Alert>
        ) : (
          <SelectMenu
            label="Where on campus"
            hint="Public places chosen by the SwapSpace admins."
            placeholder="Choose a place"
            options={spots.map((s) => ({ value: s.id, label: s.name, description: s.description }))}
            value={spotId}
            error={errors.spotId}
            onChange={(value) => {
              setSpotId(value)
              update('spotId')
            }}
          />
        ))}

      {format && !(inPerson && noSpots) && (
        <div className="meeting-editor__when">
          <DatePicker
            inline
            label={inPerson ? 'Day' : 'Day (optional)'}
            value={date}
            min={today}
            today={today}
            max={lastDay}
            error={errors.date}
            hint={
              exchange.returnDueOn
                ? `Before the return date, ${formatCampusDate(exchange.returnDueOn)}.`
                : `Up to ${limits.maxDaysAhead} days ahead.`
            }
            onChange={(value) => {
              setDate(value)
              update('date')
            }}
          />
          <div>
            <SelectMenu
              label={inPerson ? 'Time' : 'Time (optional)'}
              hint={
                inPerson ? `Campus time, between ${limits.earliestStart} and ${limits.latestStart}.` : 'Campus time.'
              }
              placeholder={date ? 'Choose a time' : 'Choose a day first'}
              options={times.map((clock) => ({ value: clock, label: clock }))}
              value={timeOk ? time : ''}
              error={errors.time}
              onChange={(value) => {
                setTime(value)
                update('time')
              }}
            />
            {date && time && timeOk && (
              <p className="meeting-editor__summary" role="status">
                <Icon name="calendar" size={16} /> {formatCampusDateLong(date)}, {time}
              </p>
            )}
          </div>
        </div>
      )}

      <div className="exchange-card__actions">
        <button type="submit" className="button" disabled={saving || (inPerson && noSpots)}>
          {saving ? (
            <>
              <Spinner /> Sending…
            </>
          ) : (
            'Send this plan'
          )}
        </button>
        <button type="button" className="button button--ghost" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
      </div>
    </form>
  )
}
