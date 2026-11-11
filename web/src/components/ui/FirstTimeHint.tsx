import { useRef, type ReactNode } from 'react'
import { useFirstTimeHint } from '../../lib/firstTimeHint'
import { Icon } from './Icon'

interface FirstTimeHintProps {
  id: string // which hint (remembered separately)
  title: string
  children: ReactNode
}

// A quiet inline note for someone seeing a screen for the first time (DESIGN.md §7.13).
// "Got it" closes it for good in this browser; focus moves to the next thing in the page.
export function FirstTimeHint({ id, title, children }: FirstTimeHintProps) {
  const [show, dismiss] = useFirstTimeHint(id)
  const ref = useRef<HTMLElement>(null)
  if (!show) return null

  function close() {
    // Keep keyboard users in place: focus whatever comes after the note.
    const next = ref.current?.nextElementSibling as HTMLElement | null
    dismiss()
    if (next) {
      if (!next.hasAttribute('tabindex')) next.setAttribute('tabindex', '-1')
      requestAnimationFrame(() => next.focus())
    }
  }

  return (
    <aside ref={ref} className="first-hint" aria-label={title}>
      <Icon name="info" size={20} className="first-hint__icon" />
      <div className="first-hint__body">
        <p className="first-hint__title">{title}</p>
        <div className="small">{children}</div>
      </div>
      <button type="button" className="button button--ghost button--sm first-hint__close" onClick={close}>
        Got it
      </button>
    </aside>
  )
}
