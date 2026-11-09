import { useId } from 'react'
import type { AvailabilitySlot, ListingOptions } from '../../api/listings'
import { Icon } from '../ui/Icon'

type GridOptions = Pick<ListingOptions, 'availability' | 'availabilityDays' | 'availabilityParts'>

function slotFor(options: GridOptions, day: string, part: string): AvailabilitySlot | undefined {
  return options.availability.find((slot) => slot.day === day && slot.part === part)
}

interface AvailabilityGridProps {
  options: GridOptions
  value: string[]
  onChange: (value: string[]) => void
  legend: string
  hint?: string
  error?: string
  emptyText?: string // what "nothing ticked" means here
}

// "When are you usually free?" as a weekly timetable: days are rows, parts of the day are
// columns (this shape fits a phone with big enough tap targets). Rows, columns and labels
// all come from GET /listing-options.
//
// Accessibility: a real <table> with row and column headers, and every cell is a real
// checkbox named after its slot ("Tuesday morning"), so screen readers and keyboards work
// as usual. The day and part headers are buttons that fill or clear a whole row/column.
export function AvailabilityGrid({
  options,
  value,
  onChange,
  legend,
  hint,
  error,
  emptyText = 'Nothing ticked: shown as "Flexible".',
}: AvailabilityGridProps) {
  const id = useId()
  const selected = new Set(value)
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ') || undefined

  // Always return values in the API's order (Monday morning first), not click order.
  function emit(next: Set<string>) {
    onChange(options.availability.map((slot) => slot.value).filter((v) => next.has(v)))
  }

  function toggle(slotValue: string) {
    const next = new Set(selected)
    if (next.has(slotValue)) next.delete(slotValue)
    else next.add(slotValue)
    emit(next)
  }

  // Fill a whole row or column; if it's already full, clear it.
  function toggleMany(slots: AvailabilitySlot[]) {
    const next = new Set(selected)
    const allOn = slots.every((slot) => next.has(slot.value))
    for (const slot of slots) {
      if (allOn) next.delete(slot.value)
      else next.add(slot.value)
    }
    emit(next)
  }

  const daySlots = (day: string) => options.availability.filter((slot) => slot.day === day)
  const partSlots = (part: string) => options.availability.filter((slot) => slot.part === part)
  const isFull = (slots: AvailabilitySlot[]) => slots.length > 0 && slots.every((slot) => selected.has(slot.value))

  return (
    <fieldset className="availability" aria-describedby={describedBy} data-invalid={error ? true : undefined}>
      <legend className="field__label">{legend}</legend>
      {hint && (
        <p className="field__hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}

      <table className="availability-grid">
        <thead>
          <tr>
            <td className="availability-grid__corner">
              {value.length > 0 && (
                <button type="button" className="link-button small" onClick={() => onChange([])}>
                  Clear
                </button>
              )}
            </td>
            {options.availabilityParts.map((part) => {
              const full = isFull(partSlots(part.value))
              return (
                <th key={part.value} scope="col">
                  <button
                    type="button"
                    className="availability-grid__head"
                    aria-pressed={full}
                    aria-label={`${part.label}, ${full ? 'clear every day' : 'select every day'}`}
                    onClick={() => toggleMany(partSlots(part.value))}
                  >
                    <span>{part.label}</span>
                    <span className="availability-grid__hours">{part.description}</span>
                  </button>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {options.availabilityDays.map((day) => {
            const full = isFull(daySlots(day.value))
            return (
              <tr key={day.value}>
                <th scope="row">
                  <button
                    type="button"
                    className="availability-grid__head availability-grid__head--day"
                    aria-pressed={full}
                    aria-label={`${day.shortLabel}, ${full ? 'clear the whole day' : 'select the whole day'}`}
                    onClick={() => toggleMany(daySlots(day.value))}
                  >
                    {day.shortLabel}
                  </button>
                </th>
                {options.availabilityParts.map((part) => {
                  const slot = slotFor(options, day.value, part.value)
                  if (!slot) return <td key={part.value} />
                  return (
                    <td key={part.value}>
                      <label className="slot">
                        <input
                          type="checkbox"
                          name="availability"
                          value={slot.value}
                          checked={selected.has(slot.value)}
                          onChange={() => toggle(slot.value)}
                        />
                        <span className="slot__box" aria-hidden="true">
                          <Icon name="check" size={16} />
                        </span>
                        <span className="visually-hidden">{slot.label}</span>
                      </label>
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>

      <p className="small muted availability__summary" aria-live="polite">
        {value.length === 0 ? emptyText : `${value.length} of ${options.availability.length} times ticked`}
      </p>

      {error && (
        <p className="field__error" id={`${id}-error`}>
          <Icon name="alert" size={16} style={{ marginTop: '0.15rem', flex: 'none' }} />
          <span>{error}</span>
        </p>
      )}
    </fieldset>
  )
}

// Read-only version for the listing and need pages: only the days that have times, one
// line each ("Tuesday · Morning, Evening"). A full 7 x 3 grid of mostly empty boxes took
// half the page to say three things. It's a plain list, so screen readers read it as is.
export function AvailabilityView({ options, value }: { options: GridOptions; value: string[] }) {
  if (value.length === 0) return <span>Flexible</span>
  const selected = new Set(value)
  const days = options.availabilityDays
    .map((day) => ({
      day,
      parts: options.availabilityParts.filter((part) => {
        const slot = slotFor(options, day.value, part.value)
        return slot ? selected.has(slot.value) : false
      }),
    }))
    .filter((row) => row.parts.length > 0)

  return (
    <ul className="availability-days">
      {days.map(({ day, parts }) => (
        <li key={day.value}>
          <span className="availability-days__day">{day.label}</span>
          <span className="availability-days__parts">
            {parts.map((part) => (
              <span key={part.value} className="tag tag--quiet" title={part.description}>
                {part.label}
                <span className="visually-hidden"> ({part.description})</span>
              </span>
            ))}
          </span>
        </li>
      ))}
    </ul>
  )
}
