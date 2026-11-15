import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { addDays, formatCampusDateLong } from '../../lib/campusTime'
import { Icon } from './Icon'

// Our own date picker (DESIGN.md: never the browser's native date input, which looks and
// behaves differently in every browser and can't show our limits).
//
// A button shows the chosen date; it opens a month calendar right under it (a disclosure,
// not a modal, so nothing traps focus). Keyboard, as in the WAI-ARIA date picker pattern:
//   ← → one day · ↑ ↓ one week · Home/End start/end of the week
//   PageUp/PageDown one month · Enter/Space choose · Esc close
// Days outside min..max stay focusable (so arrow keys never get stuck) but can't be chosen.
// Dates are "YYYY-MM-DD" strings: no time zones involved.

interface DatePickerProps {
  label: string
  value: string // "" = nothing chosen
  onChange: (value: string) => void
  min: string
  max: string
  hint?: ReactNode
  error?: string
  placeholder?: string
  inline?: boolean // always open, no toggle button (e.g. inside the meeting editor)
  today?: string // campus "today" (YYYY-MM-DD), ringed in the calendar
}

const WEEKDAYS = [
  { short: 'Mo', long: 'Monday' },
  { short: 'Tu', long: 'Tuesday' },
  { short: 'We', long: 'Wednesday' },
  { short: 'Th', long: 'Thursday' },
  { short: 'Fr', long: 'Friday' },
  { short: 'Sa', long: 'Saturday' },
  { short: 'Su', long: 'Sunday' },
]

const monthOf = (isoDate: string) => isoDate.slice(0, 7) // "2026-11"
const clamp = (date: string, min: string, max: string) => (date < min ? min : date > max ? max : date)

function addMonths(isoDate: string, months: number): string {
  const [y = 0, m = 1, d = 1] = isoDate.split('-').map(Number)
  const target = new Date(Date.UTC(y, m - 1 + months, 1))
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  target.setUTCDate(Math.min(d, lastDay)) // 31 Jan + 1 month = 28/29 Feb
  return target.toISOString().slice(0, 10)
}

// Monday = 0 ... Sunday = 6
const weekdayIndex = (isoDate: string) => (new Date(`${isoDate}T00:00:00Z`).getUTCDay() + 6) % 7

// The weeks shown for a month: full Monday-to-Sunday rows, null for padding cells.
function monthGrid(month: string): (string | null)[][] {
  const first = `${month}-01`
  const daysInMonth = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate()
  const cells: (string | null)[] = Array.from({ length: weekdayIndex(first) }, () => null)
  for (let day = 0; day < daysInMonth; day++) cells.push(addDays(first, day))
  while (cells.length % 7 !== 0) cells.push(null)
  return Array.from({ length: cells.length / 7 }, (_, row) => cells.slice(row * 7, row * 7 + 7))
}

function monthTitle(month: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(
    new Date(`${month}-01T12:00:00Z`),
  )
}

export function DatePicker({
  label,
  value,
  onChange,
  min,
  max,
  hint,
  error,
  placeholder = 'Choose a date',
  inline = false,
  today,
}: DatePickerProps) {
  const id = useId()
  const [open, setOpen] = useState(inline)
  const [focusDate, setFocusDate] = useState(() => clamp(value || min, min, max))
  const moveFocus = useRef(false) // focus the day button after keyboard moves / opening
  const tableRef = useRef<HTMLTableElement>(null)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const shown = open || inline

  // Keep the calendar on the chosen date when the value changes (React's "adjust state
  // while rendering" pattern, instead of an effect that would render twice).
  const [lastValue, setLastValue] = useState(value)
  if (value !== lastValue) {
    setLastValue(value)
    if (value) setFocusDate(clamp(value, min, max))
  }

  useEffect(() => {
    if (!moveFocus.current) return
    moveFocus.current = false
    tableRef.current?.querySelector<HTMLButtonElement>(`[data-date="${focusDate}"]`)?.focus()
  }, [focusDate, shown])

  const month = monthOf(focusDate)
  const canGoBack = monthOf(min) < month
  const canGoForward = monthOf(max) > month
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ') || undefined

  function openCalendar() {
    setFocusDate(clamp(value || min, min, max))
    moveFocus.current = true
    setOpen(true)
  }

  function choose(date: string) {
    if (date < min || date > max) return
    onChange(date)
    if (!inline) {
      setOpen(false)
      toggleRef.current?.focus()
    }
  }

  function onDayKey(event: KeyboardEvent<HTMLButtonElement>, date: string) {
    const moves: Record<string, () => string> = {
      ArrowLeft: () => addDays(date, -1),
      ArrowRight: () => addDays(date, 1),
      ArrowUp: () => addDays(date, -7),
      ArrowDown: () => addDays(date, 7),
      Home: () => addDays(date, -weekdayIndex(date)),
      End: () => addDays(date, 6 - weekdayIndex(date)),
      PageUp: () => addMonths(date, -1),
      PageDown: () => addMonths(date, 1),
    }
    if (event.key === 'Escape' && !inline) {
      event.preventDefault()
      setOpen(false)
      toggleRef.current?.focus()
      return
    }
    const move = moves[event.key]
    if (!move) return
    event.preventDefault()
    moveFocus.current = true
    setFocusDate(clamp(move(), min, max))
  }

  function showMonth(delta: number) {
    setFocusDate(clamp(addMonths(focusDate, delta), min, max))
  }

  return (
    <div className="field date-picker">
      <span className="field__label" id={`${id}-label`}>
        {label}
      </span>
      {hint && (
        <p className="field__hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}

      {!inline && (
        <button
          ref={toggleRef}
          type="button"
          className="input date-picker__toggle"
          aria-labelledby={`${id}-label ${id}-value`}
          aria-describedby={describedBy}
          aria-expanded={open}
          aria-controls={`${id}-calendar`}
          aria-invalid={error ? true : undefined}
          onClick={() => (open ? setOpen(false) : openCalendar())}
        >
          <Icon name="calendar" size={18} />
          <span id={`${id}-value`} className={value ? undefined : 'date-picker__placeholder'}>
            {value ? formatCampusDateLong(value) : placeholder}
          </span>
          <Icon name="chevronDown" size={18} className="date-picker__chevron" />
        </button>
      )}

      {shown && (
        <div
          id={`${id}-calendar`}
          className={`calendar${inline ? ' calendar--inline' : ''}`}
          role="group"
          aria-labelledby={`${id}-label`}
        >
          <div className="calendar__head">
            <button
              type="button"
              className="icon-button"
              onClick={() => showMonth(-1)}
              disabled={!canGoBack}
              aria-label="Previous month"
            >
              <Icon name="chevronLeft" size={18} />
            </button>
            <p className="calendar__title" aria-live="polite" id={`${id}-month`}>
              {monthTitle(month)}
            </p>
            <button
              type="button"
              className="icon-button"
              onClick={() => showMonth(1)}
              disabled={!canGoForward}
              aria-label="Next month"
            >
              <Icon name="chevronRight" size={18} />
            </button>
          </div>
          <table ref={tableRef} className="calendar__grid" aria-labelledby={`${id}-month`}>
            <thead>
              <tr>
                {WEEKDAYS.map((day) => (
                  <th key={day.short} scope="col" abbr={day.long}>
                    {day.short}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {monthGrid(month).map((week, row) => (
                <tr key={row}>
                  {week.map((date, col) => {
                    if (!date) return <td key={col} />
                    const outside = date < min || date > max
                    const selected = date === value
                    return (
                      <td key={date}>
                        <button
                          type="button"
                          data-date={date}
                          className="calendar__day"
                          tabIndex={date === focusDate ? 0 : -1}
                          aria-label={formatCampusDateLong(date)}
                          aria-pressed={selected}
                          aria-current={date === today ? 'date' : undefined}
                          aria-disabled={outside || undefined}
                          onClick={() => choose(date)}
                          onKeyDown={(event) => onDayKey(event, date)}
                        >
                          {Number(date.slice(8))}
                        </button>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {error && (
        <p className="field__error" id={`${id}-error`}>
          <Icon name="alert" size={16} style={{ marginTop: '0.15rem', flex: 'none' }} />
          <span>{error}</span>
        </p>
      )}
    </div>
  )
}
