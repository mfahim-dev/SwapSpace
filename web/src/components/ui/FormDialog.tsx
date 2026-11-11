import { useEffect, useId, useRef, type FormEvent, type ReactNode } from 'react'
import { Alert, Spinner } from './Feedback'

interface FormDialogProps {
  open: boolean
  title: string
  description?: ReactNode // what will happen, in plain words (HCI: error prevention)
  submitLabel: string
  busyLabel?: string
  tone?: 'default' | 'danger'
  busy: boolean
  error?: string | null // a general error; field errors belong under their fields
  onSubmit: () => void
  onClose: () => void
  children: ReactNode // the fields
}

// A short form in a native <dialog> (like ConfirmDialog, with fields). The browser makes it
// modal and accessible: the page behind is inert, Tab stays inside, Esc closes it, and focus
// returns to the button that opened it. Focus starts on the first field.
export function FormDialog({
  open,
  title,
  description,
  submitLabel,
  busyLabel = 'Saving…',
  tone = 'default',
  busy,
  error,
  onSubmit,
  onClose,
  children,
}: FormDialogProps) {
  const id = useId()
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      dialog.querySelector<HTMLElement>('input, textarea, select')?.focus()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!busy) onSubmit()
  }

  return (
    <dialog
      ref={ref}
      className="dialog report-dialog"
      aria-labelledby={`${id}-title`}
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onClose()
      }}
    >
      {open && (
        <form onSubmit={submit} noValidate>
          <h2 id={`${id}-title`} className="dialog__title">
            {title}
          </h2>
          {description && <div className="dialog__body">{description}</div>}
          <div className="form-dialog__fields">{children}</div>
          {error && (
            <Alert tone="error" title="Nothing was changed">
              <p>{error}</p>
            </Alert>
          )}
          <div className="dialog__actions">
            <button type="button" className="button button--secondary" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button type="submit" className={`button${tone === 'danger' ? ' button--danger' : ''}`} disabled={busy}>
              {busy ? (
                <>
                  <Spinner /> {busyLabel}
                </>
              ) : (
                submitLabel
              )}
            </button>
          </div>
        </form>
      )}
    </dialog>
  )
}
