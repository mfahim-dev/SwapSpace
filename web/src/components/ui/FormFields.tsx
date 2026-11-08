import {
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { Icon } from './Icon'

// Form fields with accessibility built in:
// - the <label> is always linked to the input (clicking it focuses the input)
// - hint and error text are linked with aria-describedby, so screen readers read them
// - aria-invalid marks the field red for assistive tech, not just visually
// - errors show an icon AND text, never colour alone

interface FieldShellProps {
  id: string
  label: string
  hint?: ReactNode
  error?: string
  aside?: ReactNode // e.g. a character counter, shown next to the label
  children: ReactNode
}

function FieldShell({ id, label, hint, error, aside, children }: FieldShellProps) {
  return (
    <div className="field">
      <div className="field__row">
        <label className="field__label" htmlFor={id}>
          {label}
        </label>
        {aside}
      </div>
      {children}
      {hint && (
        <p className="field__hint" id={`${id}-hint`}>
          {hint}
        </p>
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

function describedBy(id: string, hint: unknown, error: unknown) {
  const ids = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean)
  return ids.length > 0 ? ids.join(' ') : undefined
}

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  ref?: Ref<HTMLInputElement> // React 19: refs are normal props (used to focus the first error)
  label: string
  hint?: ReactNode
  error?: string
  aside?: ReactNode
}

export function TextField({ label, hint, error, aside, ...inputProps }: TextFieldProps) {
  const id = useId()
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} aside={aside}>
      <input
        id={id}
        className="input"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        {...inputProps}
      />
    </FieldShell>
  )
}

export function PasswordField({ label, hint, error, ...inputProps }: Omit<TextFieldProps, 'type'>) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <div className="password-field">
        <input
          id={id}
          className="input"
          type={visible ? 'text' : 'password'}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, hint, error)}
          {...inputProps}
        />
        {/* aria-pressed tells screen readers whether the password is currently shown.
            The label starts with the visible word, so voice control ("click Show") works. */}
        <button
          type="button"
          className="password-field__toggle"
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          aria-controls={id}
          onClick={() => setVisible((v) => !v)}
        >
          {visible ? 'Hide' : 'Show'}
        </button>
      </div>
    </FieldShell>
  )
}

interface TextAreaFieldProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'> {
  ref?: Ref<HTMLTextAreaElement>
  label: string
  hint?: ReactNode
  error?: string
  aside?: ReactNode
}

export function TextAreaField({ label, hint, error, aside, ...textareaProps }: TextAreaFieldProps) {
  const id = useId()
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} aside={aside}>
      <textarea
        id={id}
        className="textarea"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        {...textareaProps}
      />
    </FieldShell>
  )
}

interface SelectFieldProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'> {
  ref?: Ref<HTMLSelectElement>
  label: string
  hint?: ReactNode
  error?: string
  children: ReactNode // <option> elements
}

// A native <select>: works with every keyboard, screen reader and phone picker.
export function SelectField({ label, hint, error, children, ...selectProps }: SelectFieldProps) {
  const id = useId()
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <select
        id={id}
        className="input select"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        {...selectProps}
      >
        {children}
      </select>
    </FieldShell>
  )
}

interface CheckboxFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'type'> {
  ref?: Ref<HTMLInputElement>
  label: ReactNode
  error?: string
}

// One checkbox with its label to the right (e.g. a declaration the user must confirm).
export function CheckboxField({ label, error, ...inputProps }: CheckboxFieldProps) {
  const id = useId()
  return (
    <div className="field">
      <label className="checkbox-field" htmlFor={id}>
        <input
          id={id}
          type="checkbox"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          {...inputProps}
        />
        <span>{label}</span>
      </label>
      {error && (
        <p className="field__error" id={`${id}-error`}>
          <Icon name="alert" size={16} style={{ marginTop: '0.15rem', flex: 'none' }} />
          <span>{error}</span>
        </p>
      )}
    </div>
  )
}
