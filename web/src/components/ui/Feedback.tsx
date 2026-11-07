import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'

type Tone = 'error' | 'success' | 'info' | 'warning'

const TONE_ICON: Record<Tone, IconName> = {
  error: 'alert',
  success: 'checkCircle',
  info: 'info',
  warning: 'alert',
}

interface AlertProps {
  tone: Tone
  title?: string
  children?: ReactNode
}

// Errors use role="alert" (read out immediately); other messages use role="status" (polite).
export function Alert({ tone, title, children }: AlertProps) {
  return (
    <div className={`alert alert--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon name={TONE_ICON[tone]} className="alert__icon" />
      <div>
        {title && (
          <p>
            <strong>{title}</strong>
          </p>
        )}
        {children && <div>{children}</div>}
      </div>
    </div>
  )
}

export function Spinner({ label }: { label?: string }) {
  return (
    <>
      <span className="spinner" aria-hidden="true" />
      {label && <span className="visually-hidden">{label}</span>}
    </>
  )
}

// A whole-page loading state, announced to screen readers.
export function LoadingScreen({ message = 'Loading…' }: { message?: string }) {
  return (
    <div className="state-screen" role="status" aria-live="polite">
      <div className="state-screen__inner">
        <p style={{ display: 'inline-flex', gap: 'var(--space-3)', alignItems: 'center' }}>
          <Spinner />
          {message}
        </p>
      </div>
    </div>
  )
}
