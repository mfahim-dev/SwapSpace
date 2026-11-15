import { Link, useSearchParams } from 'react-router'
import { listExchanges } from '../../api/exchanges'
import { RequireSignedIn } from '../../auth/RequireSignedIn'
import { ExchangeMetaGate } from '../../components/exchanges/exchangeDisplay'
import { type ExchangeMeta } from '../../components/exchanges/exchangeText'
import { ExchangeRow } from '../../components/exchanges/ExchangeRow'
import { Spinner } from '../../components/ui/Feedback'
import { Pagination } from '../../components/ui/Pagination'
import { Segmented } from '../../components/ui/Segmented'
import { EmptyState, ErrorState } from '../../components/ui/StateMessage'
import { useDocumentTitle } from '../../lib/useDocumentTitle'
import { useLoader } from '../../lib/useLoader'

// EXC-02: every exchange I'm part of. Two questions decide the list: is it still going
// (Open) or finished (Past), and did I ask (Sent) or was I asked (Received)?
// Rows waiting for me say "Your move" (from the API's nextStep), so nothing is missed.

const VIEWS = {
  open: { label: 'Open', statuses: ['pending', 'accepted', 'in_progress'] },
  past: { label: 'Past', statuses: ['completed', 'rejected', 'cancelled'] },
} as const
type View = keyof typeof VIEWS
type Role = 'all' | 'received' | 'sent'

const ROLES: { value: Role; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'received', label: 'Received' },
  { value: 'sent', label: 'Sent' },
]

function hrefFor(view: View, role: Role, page = 1) {
  const params = new URLSearchParams()
  if (view !== 'open') params.set('view', view)
  if (role !== 'all') params.set('role', role)
  if (page > 1) params.set('page', String(page))
  const qs = params.toString()
  return `/exchanges${qs ? `?${qs}` : ''}`
}

export function ExchangesPage() {
  useDocumentTitle('Exchanges')
  return (
    <RequireSignedIn>
      {() => <ExchangeMetaGate>{(meta) => <Exchanges meta={meta} />}</ExchangeMetaGate>}
    </RequireSignedIn>
  )
}

function Exchanges({ meta }: { meta: ExchangeMeta }) {
  const [params] = useSearchParams()
  const view: View = params.get('view') === 'past' ? 'past' : 'open'
  const role: Role = params.get('role') === 'received' ? 'received' : params.get('role') === 'sent' ? 'sent' : 'all'
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1)

  const { state, previousData, reload } = useLoader(`exchanges:${view}:${role}:${page}`, () =>
    listExchanges({
      status: [...VIEWS[view].statuses],
      ...(role === 'all' ? {} : { role }),
      page,
    }),
  )
  const data = state.status === 'ready' ? state.data : previousData

  return (
    <div className="container page">
      <div className="page-header">
        <h1>Exchanges</h1>
        <p className="muted">Requests you've sent and received, and where each one is up to.</p>
      </div>

      <div className="list-toolbar">
        <Segmented
          label="Open or past exchanges"
          items={(Object.keys(VIEWS) as View[]).map((v) => ({
            label: VIEWS[v].label,
            to: hrefFor(v, role),
            current: v === view,
          }))}
        />
        {/* Same pattern as Browse: the pill switch for Open | Past, small chips for whose
            exchanges. They're links (the choice lives in the URL), drawn as chips. */}
        <nav className="filter-chips" aria-label="Sent or received">
          {ROLES.map((r) => (
            <Link
              key={r.value}
              to={hrefFor(view, r.value)}
              className="filter-chip"
              aria-current={r.value === role ? 'page' : undefined}
            >
              {r.label}
            </Link>
          ))}
        </nav>
      </div>

      {state.status === 'error' && (
        <ErrorState title="We couldn't load your exchanges" error={state.error} onRetry={reload} />
      )}

      {state.status === 'loading' && !data && (
        <p className="loading-inline" role="status">
          <Spinner /> Loading exchanges…
        </p>
      )}

      {data && state.status !== 'error' && (
        <div
          aria-busy={state.status === 'loading'}
          className={state.status === 'loading' ? 'is-refreshing' : undefined}
        >
          {data.items.length === 0 ? (
            <EmptyState
              icon="swap"
              title={view === 'open' ? 'No open exchanges' : 'Nothing here yet'}
              action={
                view === 'open' ? (
                  <Link to="/listings" className="button button--secondary">
                    Browse listings
                  </Link>
                ) : undefined
              }
            >
              {view === 'open'
                ? role === 'received'
                  ? 'When someone requests one of your listings, it shows up here.'
                  : 'Find something you need and send a request. It shows up here with its status.'
                : 'Completed, declined and cancelled exchanges are kept here for your records.'}
            </EmptyState>
          ) : (
            <>
              <p className="results-count" role="status">
                {data.total} {view === 'open' ? 'open' : 'past'} {data.total === 1 ? 'exchange' : 'exchanges'}
              </p>
              <ul className="exchange-list">
                {data.items.map((exchange) => (
                  <ExchangeRow key={exchange.id} exchange={exchange} meta={meta} />
                ))}
              </ul>
              <Pagination page={data.page} totalPages={data.totalPages} hrefFor={(p) => hrefFor(view, role, p)} />
            </>
          )}
        </div>
      )}
    </div>
  )
}
