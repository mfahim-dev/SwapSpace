import { useState, type ReactNode } from 'react'
import type { Exchange, ExchangeOptions } from '../../api/exchanges'
import { statusLabel } from '../../api/exchanges'
import { useLoader } from '../../lib/useLoader'
import { LoadingScreen } from '../ui/Feedback'
import { Icon, type IconName } from '../ui/Icon'
import { ErrorState } from '../ui/StateMessage'
import { loadExchangeMeta, reachedBeforeEnd, STEP_STATUSES, STEPS, stepIndex, type ExchangeMeta } from './exchangeText'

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

// One style per status, the same everywhere (HCI: consistency; DESIGN.md §6.3). Always icon +
// the API's word. Declined is crimson danger, never the coral Need colour.
const STATUS_STYLES: Record<string, { tone: string; icon: IconName }> = {
  // All soft tints (user decision 2026-11-16): solid blue is only for primary buttons.
  pending: { tone: 'warning', icon: 'clock' },
  accepted: { tone: 'info', icon: 'check' },
  in_progress: { tone: 'info', icon: 'arrowRight' },
  completed: { tone: 'neutral', icon: 'checkCircle' },
  rejected: { tone: 'danger', icon: 'x' },
  cancelled: { tone: 'neutral', icon: 'ban' },
}

export function ExchangeStatusBadge({ status, options }: { status: string; options: ExchangeOptions }) {
  return <StatusBadgeView status={status} label={statusLabel(options, status)} />
}

// The badge itself, for places that already have the label (the landing's sample stage).
export function StatusBadgeView({ status, label }: { status: string; label: string }) {
  const style = STATUS_STYLES[status] ?? { tone: 'neutral', icon: 'info' as IconName }
  return (
    <span className={`badge badge--${style.tone}`}>
      <Icon name={style.icon} size={14} />
      {label}
    </span>
  )
}

// The progress line at the top of an exchange. Display only: it reads the status (and, for an
// ended exchange, how far it got); it never decides what anyone may do.
export function Stepper({ exchange, options }: { exchange: Exchange; options?: ExchangeOptions }) {
  const current = stepIndex(exchange)
  const labels = STEP_STATUSES.map((status, index) => (options ? statusLabel(options, status) : STEPS[index]))
  if (current >= 0) return <StepperView current={current} labels={labels} />
  return (
    <StepperView
      current={reachedBeforeEnd(exchange)}
      labels={labels}
      ended={options ? statusLabel(options, exchange.status) : 'Ended'}
    />
  )
}

interface StepperViewProps {
  current: number // index of the current step (0 = Pending)
  label?: string
  labels?: readonly string[]
  ended?: string // set when the exchange ended early: its label (e.g. "Declined") becomes a ✕ end step
}

// The same stepper for a given step (also used with sample data on the help page).
// Done = brand dot with a tick; current = thick brand ring; todo = outline (DESIGN.md §6.8).
export function StepperView({ current, label = 'Progress', labels = STEPS, ended }: StepperViewProps) {
  // The one status-change cue (DESIGN.md §5.3): when the step moves forward ON SCREEN, the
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
  const last = labels.length - 1
  // Ended early: the steps it reached, then the ending. Completed: every step done.
  const steps = ended ? [...labels.slice(0, current + 1), ended] : labels
  return (
    <ol className={`stepper${ended ? ' stepper--ended' : ''}`} aria-label={label}>
      {steps.map((step, index) => {
        const isEnd = Boolean(ended) && index === steps.length - 1
        const state = isEnd
          ? 'ended'
          : ended || index < current || (index === current && current === last)
            ? 'done'
            : index === current
              ? 'current'
              : 'todo'
        const reached = from !== null && index > from && index <= current
        return (
          <li
            key={`${index}-${step}`}
            className={`stepper__step stepper__step--${state}${reached ? ' stepper__step--reached' : ''}`}
            aria-current={
              state === 'current' || isEnd || (state === 'done' && index === current && !ended) ? 'step' : undefined
            }
          >
            <span className="stepper__marker" aria-hidden="true">
              {state === 'done' && <Icon name="check" size={14} />}
              {state === 'ended' && <Icon name="x" size={14} />}
            </span>
            <span className="stepper__label">
              {step}
              {/* The space sits outside the hidden span, so screen readers say "Pending (done)". */}
              {state !== 'ended' && (
                <>
                  {' '}
                  <span className="visually-hidden">
                    {state === 'done' ? '(done)' : state === 'current' ? '(current step)' : '(to do)'}
                  </span>
                </>
              )}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
