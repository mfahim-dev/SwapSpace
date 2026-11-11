import { useState, type ReactNode } from 'react'
import type { Exchange, ExchangeOptions } from '../../api/exchanges'
import { statusLabel } from '../../api/exchanges'
import { useLoader } from '../../lib/useLoader'
import { LoadingScreen } from '../ui/Feedback'
import { Icon } from '../ui/Icon'
import { ErrorState } from '../ui/StateMessage'
import { loadExchangeMeta, STEPS, stepIndex, type ExchangeMeta } from './exchangeText'

// Presentation for exchanges. Labels and rules come from the API (GET /exchange-options,
// viewerCan, nextStep); this file only decides colours, icons and wording around them.

// Loads listing + exchange labels (both cached per visit) before showing an exchange screen.
export function ExchangeMetaGate({ children }: { children: (meta: ExchangeMeta) => ReactNode }) {
  const { state, reload } = useLoader('exchange-meta', loadExchangeMeta)
  if (state.status === 'loading') return <LoadingScreen message="Loading…" />
  if (state.status === 'error') {
    return (
      <div className="container page">
        <ErrorState title="We couldn't load this page" error={state.error} onRetry={reload} />
      </div>
    )
  }
  return <>{children(state.data)}</>
}

// One colour per status, the same everywhere (HCI: consistency). Always with a word.
const STATUS_TONES: Record<string, string> = {
  pending: 'warning',
  accepted: 'info',
  in_progress: 'brand',
  completed: 'success',
  rejected: 'neutral',
  cancelled: 'neutral',
}

export function ExchangeStatusBadge({ status, options }: { status: string; options: ExchangeOptions }) {
  return (
    <span className={`badge badge--${STATUS_TONES[status] ?? 'neutral'}`}>
      <span className="badge__dot" />
      {statusLabel(options, status)}
    </span>
  )
}

// The progress line at the top of an exchange. Display only: it reads the status and
// whether the meeting is confirmed; it never decides what anyone may do.
export function Stepper({ exchange }: { exchange: Exchange }) {
  return <StepperView current={stepIndex(exchange)} />
}

// The same stepper for a given step (also used with sample data on the help page).
export function StepperView({ current, label = 'Progress' }: { current: number; label?: string }) {
  // The one status-change cue (DESIGN.md §7.9): when the step moves forward ON SCREEN, the
  // newly reached step fills over .2s. Not on first load, and off under reduced motion (CSS).
  // React's "store the previous value in state" pattern: when `current` changes, remember the
  // step it moved from (null until the first change, so nothing animates on first load).
  const [seen, setSeen] = useState(current)
  const [from, setFrom] = useState<number | null>(null)
  if (current !== seen) {
    setSeen(current)
    setFrom(seen)
  }
  if (current < 0) return null
  return (
    <ol className="stepper" aria-label={label}>
      {STEPS.map((step, index) => {
        const state = index <= current ? 'done' : index === current + 1 ? 'next' : 'todo'
        const reached = from !== null && index > from && index <= current
        return (
          <li key={step} className={`stepper__step stepper__step--${state}${reached ? ' stepper__step--reached' : ''}`}>
            <span className="stepper__marker" aria-hidden="true">
              {state === 'done' ? <Icon name="check" size={14} /> : index + 1}
            </span>
            <span className="stepper__label">
              {step}
              <span className="visually-hidden">
                {state === 'done' ? ' (done)' : state === 'next' ? ' (next)' : ''}
              </span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}
