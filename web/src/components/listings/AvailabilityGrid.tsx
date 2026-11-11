import { useId } from 'react'
import type { AvailabilitySlot, ListingOptions } from '../../api/listings'
import { Icon } from '../ui/Icon'

type GridOptions = Pick<ListingOptions, 'availability' | 'availabilityDays' | 'availabilityParts'>

function slotFor(options: GridOptions, day: string, part: string): AvailabilitySlot | undefined {
  return options.availability.find((slot) => slot.day === day && slot.part === part)
}

interface AvailabilityPickerProps {
  options: GridOptions
  value: string[]
  onChange: (value: string[]) => void
  legend: string
  hint?: string
  error?: string
  emptyText?: string // what "nothing chosen" means here
}

// Presentation grouping only: which days count as "weekdays" and "weekends". The slots,
// parts of the day and every label still come from GET /listing-options.
const DAY_GROUPS = [
  { key: 'weekdays', label: 'Weekdays', range: 'Mon to Fri', days: ['mon', 'tue', 'wed', 'thu', 'fri'] },
  { key: 'weekends', label: 'Weekends', range: 'Sat and Sun', days: ['sat', 'sun'] },
]

// "When are you usually free?" as a few simple chips: Weekdays or Weekends, times of the day,
// or "Flexible" (nothing chosen). Each chip stands for a set of the API's weekly slots (for
// example Weekdays + Evening = Monday to Friday evening), so the API and the saved data are
// unchanged. A chip is "on" when every slot it stands for is chosen.
//
// Accessibility: real checkboxes inside labelled groups (fieldset > role="group"), so a
// keyboard and a screen reader work as for any checkbox.
export function AvailabilityGrid({
  options,
  value,
  onChange,
  legend,
  hint,
  error,
  emptyText = 'Nothing chosen: shown as "Flexible".',
}: AvailabilityPickerProps) {
  const id = useId()
  const selected = new Set(value)
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ') || undefined

  const slotsOf = (days: string[], part: string) =>
    options.availability.filter((slot) => days.includes(slot.day) && slot.part === part)
  const isOn = (slots: AvailabilitySlot[]) => slots.length > 0 && slots.every((slot) => selected.has(slot.value))

  // Always return values in the API's order (Monday morning first), not click order.
  function emit(next: Set<string>) {
    onChange(options.availability.map((slot) => slot.value).filter((v) => next.has(v)))
  }

  function toggle(slots: AvailabilitySlot[]) {
    const next = new Set(selected)
    const on = isOn(slots)
    for (const slot of slots) {
      if (on) next.delete(slot.value)
      else next.add(slot.value)
    }
    emit(next)
  }

  // Times chosen before (for example a single "Tuesday morning") that no chip stands for on
  // its own: kept as they are, said out loud, and removable, so editing never loses them.
  const covered = new Set<string>()
  for (const group of DAY_GROUPS) {
    for (const part of options.availabilityParts) {
      const slots = slotsOf(group.days, part.value)
      if (isOn(slots)) slots.forEach((slot) => covered.add(slot.value))
    }
  }
  const leftover = value.filter((v) => !covered.has(v))

  return (
    <fieldset className="availability" aria-describedby={describedBy} data-invalid={error ? true : undefined}>
      <legend className="field__label">{legend}</legend>
      {hint && (
        <p className="field__hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}

      <div className="availability-chips">
        {DAY_GROUPS.map((group) => (
          <div
            key={group.key}
            role="group"
            aria-label={`${group.label} (${group.range})`}
            className="availability-chips__row"
          >
            <span className="availability-chips__day" aria-hidden="true">
              {group.label}
              <span className="availability-chips__range">{group.range}</span>
            </span>
            <div className="choice-group__options">
              {options.availabilityParts.map((part) => {
                const slots = slotsOf(group.days, part.value)
                if (slots.length === 0) return null
                return (
                  <label key={part.value} className="choice">
                    <input
                      type="checkbox"
                      name="availability"
                      checked={isOn(slots)}
                      aria-label={`${group.label}, ${part.label.toLowerCase()} (${part.description})`}
                      onChange={() => toggle(slots)}
                    />
                    <span className="choice__box">
                      <span className="choice__text">
                        <span className="choice__label">{part.label}</span>
                        <span className="availability-chips__hours">{part.description}</span>
                      </span>
                      <span className="choice__check" aria-hidden="true">
                        <Icon name="check" size={14} />
                      </span>
                    </span>
                  </label>
                )
              })}
            </div>
          </div>
        ))}

        <label className="choice availability-chips__flexible">
          <input
            type="checkbox"
            name="availability-flexible"
            checked={value.length === 0}
            onChange={() => value.length > 0 && onChange([])}
          />
          <span className="choice__box">
            <span className="choice__label">Flexible, any time</span>
            <span className="choice__check" aria-hidden="true">
              <Icon name="check" size={14} />
            </span>
          </span>
        </label>
      </div>

      <p className="small muted availability__summary" aria-live="polite">
        {value.length === 0 ? emptyText : 'You can agree an exact time for each exchange.'}
        {leftover.length > 0 && (
          <>
            {' '}
            Also kept: {leftover.length} specific {leftover.length === 1 ? 'time' : 'times'} you chose earlier.{' '}
            <button type="button" className="link-button" onClick={() => emit(covered)}>
              Remove {leftover.length === 1 ? 'it' : 'them'}
            </button>
          </>
        )}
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
