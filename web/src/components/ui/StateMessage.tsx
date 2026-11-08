import type { ReactNode } from 'react'
import { errorMessage } from '../../lib/errorMessage'
import { Icon, type IconName } from './Icon'

// Inline (in-page) empty and error states. Full-page versions live in .state-screen.

interface EmptyStateProps {
  icon: IconName
  title: string
  children?: ReactNode
  action?: ReactNode
}

export function EmptyState({ icon, title, children, action }: EmptyStateProps) {
  return (
    <div className="empty-state">
      <span className="feature__icon">
        <Icon name={icon} size={24} />
      </span>
      <h2 className="empty-state__title">{title}</h2>
      {children && <div className="muted">{children}</div>}
      {action && <div className="empty-state__action">{action}</div>}
    </div>
  )
}

interface ErrorStateProps {
  title: string
  error: unknown
  onRetry?: () => void
}

export function ErrorState({ title, error, onRetry }: ErrorStateProps) {
  return (
    <div className="empty-state" role="alert">
      <span className="icon-circle icon-circle--danger">
        <Icon name="alert" size={24} />
      </span>
      <h2 className="empty-state__title">{title}</h2>
      <p className="muted">{errorMessage(error)}</p>
      {onRetry && (
        <div className="empty-state__action">
          <button type="button" className="button button--secondary" onClick={onRetry}>
            <Icon name="refresh" size={18} />
            Try again
          </button>
        </div>
      )}
    </div>
  )
}
