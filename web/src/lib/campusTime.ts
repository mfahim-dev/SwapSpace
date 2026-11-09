// Dates and times on campus. The API works in the campus time zone (sent by
// GET /exchange-options as limits.meeting.timeZone, e.g. "Asia/Karachi"), so a student
// whose laptop is set to another zone still sees and picks campus times.
//
// Calendar dates are plain "YYYY-MM-DD" strings: they compare correctly as text and
// never shift by a day when converted between zones.

// "en-CA" formats dates exactly as YYYY-MM-DD.
export function campusDateOf(moment: Date | string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(moment))
}

export function campusToday(timeZone: string, now: Date = new Date()): string {
  return campusDateOf(now, timeZone)
}

// "HH:MM" on campus for a moment ("en-GB" + h23 gives "08:05", never "8:05 am").
export function campusClockOf(moment: Date | string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(
    new Date(moment),
  )
}

// "2026-11-30" + 2 days -> "2026-12-02" (pure calendar maths).
export function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

// The zone's UTC offset on a date, as "+05:00" (from the browser's time zone data, so we
// never hard-code Pakistan's offset).
export function offsetOn(isoDate: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' }).formatToParts(
    new Date(`${isoDate}T12:00:00Z`),
  )
  const name = parts.find((part) => part.type === 'timeZoneName')?.value ?? 'GMT'
  const match = /GMT([+-]\d{2}):?(\d{2})?/.exec(name)
  return match ? `${match[1]}:${match[2] ?? '00'}` : '+00:00'
}

// A campus date + "HH:MM" -> ISO date-time with the campus offset, as the API expects:
// "2026-11-12T14:30:00+05:00".
export function campusDateTime(isoDate: string, clock: string, timeZone: string): string {
  return `${isoDate}T${clock}:00${offsetOn(isoDate, timeZone)}`
}

// "Wed 12 Nov 2026" (the year only when it isn't this year).
export function formatCampusDate(isoDate: string, now: Date = new Date()): string {
  const date = new Date(`${isoDate}T12:00:00Z`)
  const sameYear = date.getUTCFullYear() === now.getUTCFullYear()
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  }).format(date)
}

// "Wednesday 12 November 2026" for screen readers and confirmations.
export function formatCampusDateLong(isoDate: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${isoDate}T12:00:00Z`))
}

// "Wed 12 Nov, 14:30" in campus time.
export function formatCampusMoment(moment: string, timeZone: string, now: Date = new Date()): string {
  return `${formatCampusDate(campusDateOf(moment, timeZone), now)}, ${campusClockOf(moment, timeZone)}`
}

// Quarter-hour times between two "HH:MM" clocks, inclusive: ["08:00", "08:15", ...].
export function clockSteps(from: string, to: string, stepMinutes: number): string[] {
  const toMinutes = (clock: string) => {
    const [h = 0, m = 0] = clock.split(':').map(Number)
    return h * 60 + m
  }
  const steps: string[] = []
  for (let t = toMinutes(from); t <= toMinutes(to); t += stepMinutes) {
    steps.push(`${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`)
  }
  return steps
}

// Relative day words for lists: "Today", "Yesterday", or "12 Nov".
export function relativeDay(moment: string, timeZone: string, now: Date = new Date()): string {
  const day = campusDateOf(moment, timeZone)
  const today = campusToday(timeZone, now)
  if (day === today) return 'Today'
  if (day === addDays(today, -1)) return 'Yesterday'
  return new Intl.DateTimeFormat('en-GB', { timeZone, day: 'numeric', month: 'short' }).format(new Date(moment))
}

// "Wed 12 Nov": the campus day of a moment.
export function formatCampusDay(moment: string, timeZone: string, now: Date = new Date()): string {
  return formatCampusDate(campusDateOf(moment, timeZone), now)
}
