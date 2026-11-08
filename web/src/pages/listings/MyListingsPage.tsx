import { Link, useSearchParams } from 'react-router'
import { getMyListings, type ListingMeta } from '../../api/listings'
import { RequireSignedIn } from '../../auth/RequireSignedIn'
import { ListingCard } from '../../components/listings/ListingCard'
import { ListingMetaGate } from '../../components/listings/ListingMetaGate'
import { Spinner } from '../../components/ui/Feedback'
import { Icon } from '../../components/ui/Icon'
import { Pagination } from '../../components/ui/Pagination'
import { EmptyState, ErrorState } from '../../components/ui/StateMessage'
import { useDocumentTitle } from '../../lib/useDocumentTitle'
import { useLoader } from '../../lib/useLoader'

const TABS = [
  { status: 'active', label: 'Active' },
  { status: 'archived', label: 'Archived' },
] as const

export function MyListingsPage() {
  useDocumentTitle('My listings')
  return (
    <RequireSignedIn>{() => <ListingMetaGate>{(meta) => <MyListings meta={meta} />}</ListingMetaGate>}</RequireSignedIn>
  )
}

function hrefFor(status: string, page: number) {
  const params = new URLSearchParams()
  if (status !== 'active') params.set('status', status)
  if (page > 1) params.set('page', String(page))
  const qs = params.toString()
  return `/me/listings${qs ? `?${qs}` : ''}`
}

function MyListings({ meta }: { meta: ListingMeta }) {
  // The tab and page live in the URL, so refresh, the back button and bookmarks all work.
  const [params] = useSearchParams()
  const status = params.get('status') === 'archived' ? 'archived' : 'active'
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1)
  const { state, reload } = useLoader(`my-listings:${status}:${page}`, () => getMyListings({ status, page }))

  return (
    <div className="container page">
      <div className="page-header page-header--with-action">
        <div>
          <h1>My listings</h1>
          <p className="muted">Everything you've offered. Archived listings are hidden from other students.</p>
        </div>
        <Link to="/listings/new" className="button">
          <Icon name="plus" size={18} />
          Post a listing
        </Link>
      </div>

      <nav className="tabs" aria-label="Listing status">
        {TABS.map((tab) => (
          <Link
            key={tab.status}
            to={hrefFor(tab.status, 1)}
            className="tabs__tab"
            aria-current={tab.status === status ? 'page' : undefined}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      {state.status === 'loading' && (
        <p className="loading-inline" role="status">
          <Spinner /> Loading your listings…
        </p>
      )}

      {state.status === 'error' && (
        <ErrorState title="We couldn't load your listings" error={state.error} onRetry={reload} />
      )}

      {state.status === 'ready' && state.data.items.length === 0 && (
        state.data.total > 0 ? (
          // e.g. an old link to page 4 after archiving things
          <EmptyState
            icon="list"
            title="Nothing on this page"
            action={
              <Link to={hrefFor(status, 1)} className="button button--secondary">
                Go to the first page
              </Link>
            }
          />
        ) : status === 'active' ? (
          <EmptyState
            icon="tag"
            title="You haven't posted anything yet"
            action={
              <Link to="/listings/new" className="button">
                <Icon name="plus" size={18} />
                Post your first listing
              </Link>
            }
          >
            Offer a textbook, your notes or help with a subject you know well.
          </EmptyState>
        ) : (
          <EmptyState icon="archive" title="No archived listings">
            When you archive a listing, it moves here.
          </EmptyState>
        )
      )}

      {state.status === 'ready' && state.data.items.length > 0 && (
        <>
          <p className="small muted results-count" role="status">
            {state.data.total} {status} {state.data.total === 1 ? 'listing' : 'listings'}
          </p>
          <ul className="listing-grid">
            {state.data.items.map((listing) => (
              <li key={listing.id}>
                <ListingCard
                  listing={listing}
                  options={meta.options}
                  href={`/listings/${listing.id}`}
                  showOwner={false}
                  headingLevel="h2"
                />
              </li>
            ))}
          </ul>
          <Pagination page={state.data.page} totalPages={state.data.totalPages} hrefFor={(p) => hrefFor(status, p)} />
        </>
      )}
    </div>
  )
}
