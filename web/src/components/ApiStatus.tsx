import { useEffect, useState } from 'react'
import { ApiError } from '../api/client'
import { getHealth, type HealthReport } from '../api/health'

type State =
  | { kind: 'loading' }
  | { kind: 'loaded'; report: HealthReport }
  | { kind: 'error'; message: string }

const DATABASE_LABELS: Record<HealthReport['database'], string> = {
  connected: 'Connected',
  unreachable: 'Unreachable',
  not_configured: 'Not configured',
}

// Calls the API and turns the result (or the error) into the next screen state.
async function fetchHealthState(): Promise<State> {
  try {
    return { kind: 'loaded', report: await getHealth() }
  } catch (err) {
    const message = err instanceof ApiError ? err.message : 'Something went wrong.'
    return { kind: 'error', message }
  }
}

// Shows whether the website can reach the API and the API can reach the database.
// Handles every state: loading, success, partial failure, and failure with retry.
export function ApiStatus() {
  const [state, setState] = useState<State>({ kind: 'loading' })

  useEffect(() => {
    let ignore = false // true if the component unmounts before the answer arrives
    void fetchHealthState().then((next) => {
      if (!ignore) setState(next)
    })
    return () => {
      ignore = true
    }
  }, [])

  function handleRetry() {
    setState({ kind: 'loading' })
    void fetchHealthState().then(setState)
  }

  return (
    <section className="card" aria-labelledby="api-status-heading">
      <h2 id="api-status-heading">System status</h2>

      {/* role="status" makes screen readers announce changes politely */}
      <div role="status" aria-live="polite">
        {state.kind === 'loading' && <p className="muted">Checking the server…</p>}

        {state.kind === 'loaded' && (
          <dl className="status-list">
            <div>
              <dt>API</dt>
              <dd>
                <span className={`badge badge--${state.report.status === 'ok' ? 'success' : 'warning'}`}>
                  {state.report.status === 'ok' ? 'Online' : 'Degraded'}
                </span>
              </dd>
            </div>
            <div>
              <dt>Database</dt>
              <dd>
                <span className={`badge badge--${state.report.database === 'connected' ? 'success' : 'warning'}`}>
                  {DATABASE_LABELS[state.report.database]}
                </span>
              </dd>
            </div>
          </dl>
        )}

        {state.kind === 'error' && (
          <p className="error-text">
            <span className="badge badge--danger">Offline</span> {state.message}
          </p>
        )}
      </div>

      {state.kind !== 'loading' && (
        <button type="button" className="button" onClick={handleRetry}>
          Check again
        </button>
      )}
    </section>
  )
}
