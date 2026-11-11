import { useId } from 'react'
import { Counter } from '../ui/Counter'
import { TextAreaField } from '../ui/FormFields'
import { Icon } from '../ui/Icon'

interface ReasonNoteFieldsProps {
  legend: string
  reasons: { code: string; label: string }[]
  reason: string
  onReason: (code: string) => void
  note: string
  onNote: (note: string) => void
  noteHint: string
  noteMax: number
  errors: { reason?: string; note?: string }
}

// "Why?" as a radio list from the API, then the internal note (staff only). Used by every
// account decision; the same pattern as the moderation case actions.
export function ReasonNoteFields({
  legend,
  reasons,
  reason,
  onReason,
  note,
  onNote,
  noteHint,
  noteMax,
  errors,
}: ReasonNoteFieldsProps) {
  const id = useId()
  return (
    <>
      <fieldset className="reason-picker" aria-describedby={errors.reason ? `${id}-reason-error` : undefined}>
        <legend className="field__label">{legend}</legend>
        {reasons.map((r) => (
          <label key={r.code} className="reason-picker__option">
            <input
              type="radio"
              name={`${id}-reason`}
              value={r.code}
              checked={reason === r.code}
              aria-invalid={errors.reason ? true : undefined}
              onChange={() => onReason(r.code)}
            />
            {r.label}
          </label>
        ))}
        {errors.reason && (
          <p className="field__error" id={`${id}-reason-error`}>
            <Icon name="alert" size={16} /> <span>{errors.reason}</span>
          </p>
        )}
      </fieldset>
      <TextAreaField
        label="Internal note"
        hint={noteHint}
        value={note}
        rows={3}
        aside={<Counter length={note.trim().length} limit={noteMax} />}
        error={errors.note}
        onChange={(event) => onNote(event.target.value)}
      />
    </>
  )
}
