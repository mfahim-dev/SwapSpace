import { Link, useSearchParams } from 'react-router'
import type { ListingMeta } from '../../api/listings'
import { getMyNeeds } from '../../api/needs'
import { RequireSignedIn } from '../../auth/RequireSignedIn'
import { ListingMetaGate } from '../../components/listings/ListingMetaGate'
import { MyPostsHeader } from '../../components/listings/MyPostsHeader'
import { NeedCard } from '../../components/listings/NeedCard'
import { Spinner } from '../../components/ui/Feedback'
import { Icon } from '../../components/ui/Icon'
import { Pagination } from '../../components/ui/Pagination'
import { EmptyState, ErrorState } from '../../components/ui/StateMessage'
import { useDocumentTitle } from '../../lib/useDocumentTitle'
import { useLoader } from '../../lib/useLoader'

const TABS = [
  { status: 'open', label: 'Open' },
  { status: 'closed', label: 'Closed' },
] as const

export function MyNeedsPage() {
  useDocumentTitle('My needs')
  return <RequireSignedIn>{() => <ListingMetaGate>{(meta) => <MyNeeds meta={meta} />}</ListingMetaGate>}</RequireSignedIn>
}

function hrefFor(status: string, page: number) {
  const params = new URLSearchParams()
  if (status !== 'open') params.set('status', status)
  if (page > 1) params.set('page', String(page))
  const qs = params.toString()
  return `/me/needs${qs ? `?${qs}` : ''}`
}

function MyNeeds({ meta }: { meta: ListingMeta }) {
  const [params] = useSearchParams()
  const status = params.get('status') === 'closed' ? 'closed' : 'open'
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1)
  const { state, reload } = useLoader(`my-needs:${status}:${page}`, () => getMyNeeds({ status, page }))

  return (
    <div className="container page">
      <MyPostsHeader current="needs">
        <nav className="filter-chips" aria-label="Need status">
          {TABS.map((tab) => (
            <Link
              key={tab.status}
              to={hrefFor(tab.status, 1)}
              className="filter-chip"
              aria-current={tab.status === status ? 'page' : undefined}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
      </MyPostsHeader>

      {state.status === 'loading' && (
        <p className="loading-inline" role="status">
          <Spinner /> Loading your needs…
        </p>
      )}
      {state.status === 'error' && <ErrorState title="We couldn't load your needs" error={state.error} onRetry={reload} />}

      {state.status === 'ready' &&
        state.data.items.length === 0 &&
        (state.data.total > 0 ? (
          <EmptyState
            icon="list"
            title="Nothing on this page"
            action={
              <Link to={hrefFor(status, 1)} className="button button--secondary">
                Go to the first page
              </Link>
            }
          />
        ) : status === 'open' ? (
          <EmptyState
            icon="search"
            title="You haven't asked for anything yet"
            action={
              <Link to="/needs/new" className="button">
                <Icon name="plus" size={18} />
                Post a need
              </Link>
            }
          >
            Looking for a book, someone's notes or help with a subject? Ask, and others can find it.
          </EmptyState>
        ) : (
          <EmptyState icon="archive" title="No closed needs">
            When you close a need (found it, or no longer needed), it moves here.
          </EmptyState>
        ))}

      {state.status === 'ready' && state.data.items.length > 0 && (
        <>
          <p className="small muted results-count" role="status">
            {state.data.total} {status} {state.data.total === 1 ? 'need' : 'needs'}
          </p>
          <ul className="listing-grid">
            {state.data.items.map((need) => (
              <li key={need.id}>
                <NeedCard need={need} options={meta.options} href={`/needs/${need.id}`} showOwner={false} headingLevel="h2" />
              </li>
            ))}
          </ul>
          <Pagination page={state.data.page} totalPages={state.data.totalPages} hrefFor={(p) => hrefFor(status, p)} />
        </>
      )}
    </div>
  )
}
