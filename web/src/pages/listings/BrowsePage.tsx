import { useId, useState, type FormEvent } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { ApiError } from '../../api/client'
import { browseQuery, getListings, type BrowseFilters as Filters, type ListingMeta } from '../../api/listings'
import { RequireSignedIn } from '../../auth/RequireSignedIn'
import { BrowseFilters } from '../../components/listings/BrowseFilters'
import { ListingCard } from '../../components/listings/ListingCard'
import { ListingMetaGate } from '../../components/listings/ListingMetaGate'
import { Spinner } from '../../components/ui/Feedback'
import { Icon } from '../../components/ui/Icon'
import { Pagination } from '../../components/ui/Pagination'
import { EmptyState, ErrorState } from '../../components/ui/StateMessage'
import { activeFilterCount, hasAnyFilter, parseBrowseParams } from '../../lib/browseParams'
import { useDocumentTitle } from '../../lib/useDocumentTitle'
import { useLoader } from '../../lib/useLoader'

export function BrowsePage() {
  useDocumentTitle('Browse listings')
  return <RequireSignedIn>{() => <ListingMetaGate>{(meta) => <Browse meta={meta} />}</ListingMetaGate>}</RequireSignedIn>
}

// The search box keeps its own text while typing; it's sent on Enter / "Search".
// `key={filters.q}` on it resets the box whenever the URL's search changes (e.g. Clear all).
function SearchBox({ initial, onSearch }: { initial: string; onSearch: (q: string) => void }) {
  const [text, setText] = useState(initial)
  const id = useId()

  function submit(event: FormEvent) {
    event.preventDefault()
    onSearch(text.trim())
  }

  return (
    <form role="search" className="search-box" onSubmit={submit}>
      <label htmlFor={id} className="visually-hidden">
        Search listings
      </label>
      <Icon name="search" size={20} className="search-box__icon" />
      <input
        id={id}
        type="search"
        className="input search-box__input"
        placeholder="Search: e.g. SQL, calculator, Discrete Maths notes"
        maxLength={100}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <button type="submit" className="button">
        Search
      </button>
    </form>
  )
}

function Browse({ meta }: { meta: ListingMeta }) {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const filters = parseBrowseParams(params)
  const query = browseQuery(filters)
  const { state, previousData, reload } = useLoader(`browse:${query}`, () => getListings(filters))
  const [filtersOpen, setFiltersOpen] = useState(false)
  const filtersId = useId()
  const activeCount = activeFilterCount(filters)

  // Any filter change starts again at page 1. `replace` keeps the back button useful:
  // it goes back to where you came from, not through every chip you clicked.
  function change(changes: Partial<Filters>, { replace = true } = {}) {
    const next = { ...filters, ...changes, page: changes.page ?? 1 }
    setParams(browseQuery(next), { replace })
  }

  const clearAll = () => setParams('', { replace: false })
  const pageHref = (page: number) => {
    const qs = browseQuery({ ...filters, page })
    return `/listings${qs ? `?${qs}` : ''}`
  }

  // While new results load, keep showing the previous ones (dimmed) instead of a blank page.
  const page = state.status === 'ready' ? state.data : previousData
  const loading = state.status === 'loading'

  return (
    <div className="container page">
      <div className="page-header page-header--with-action">
        <div>
          <h1>Browse listings</h1>
          <p className="muted">Books, notes and skills offered by students on campus.</p>
        </div>
        <Link to="/listings/new" className="button button--secondary">
          <Icon name="plus" size={18} />
          Post a listing
        </Link>
      </div>

      <SearchBox key={filters.q ?? ''} initial={filters.q ?? ''} onSearch={(q) => change({ q: q || undefined }, { replace: false })} />

      <div className="browse-layout">
        <div className="browse-layout__filters">
          <button
            type="button"
            className="button button--secondary browse-filters-toggle"
            aria-expanded={filtersOpen}
            aria-controls={filtersId}
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <Icon name="filter" size={18} />
            {filtersOpen ? 'Hide filters' : 'Filters'}
            {activeCount > 0 && <span className="badge badge--info">{activeCount}</span>}
          </button>
          <BrowseFilters
            id={filtersId}
            meta={meta}
            filters={filters}
            open={filtersOpen}
            onChange={(changes) => change(changes)}
            onClear={clearAll}
          />
        </div>

        <section className="browse-results" aria-labelledby="results-heading" aria-busy={loading}>
          <h2 id="results-heading" className="visually-hidden">
            Results
          </h2>

          {state.status === 'error' && <BrowseError error={state.error} onRetry={reload} onClear={clearAll} />}

          {state.status !== 'error' && !page && (
            <p className="loading-inline" role="status">
              <Spinner /> Loading listings…
            </p>
          )}

          {state.status !== 'error' && page && (
            <>
              <div className="results-bar">
                <p className="small muted results-count" role="status">
                  {loading ? 'Updating…' : `${page.total} ${page.total === 1 ? 'listing' : 'listings'}`}
                  {filters.q && !loading && <> for “{filters.q}”</>}
                </p>
                {hasAnyFilter(filters) && (
                  <button type="button" className="link-button small" onClick={clearAll}>
                    Clear search and filters
                  </button>
                )}
              </div>

              {page.items.length === 0 ? (
                hasAnyFilter(filters) ? (
                  <EmptyState
                    icon="search"
                    title="No listings match"
                    action={
                      <button type="button" className="button button--secondary" onClick={clearAll}>
                        Clear search and filters
                      </button>
                    }
                  >
                    Try fewer words, another category, or fewer filters.
                  </EmptyState>
                ) : (
                  <EmptyState
                    icon="tag"
                    title="Nothing posted yet"
                    action={
                      <Link to="/listings/new" className="button">
                        <Icon name="plus" size={18} />
                        Post the first listing
                      </Link>
                    }
                  >
                    Be the first to offer a book, your notes or a skill.
                  </EmptyState>
                )
              ) : (
                <ul className={`listing-grid listing-grid--browse${loading ? ' is-stale' : ''}`}>
                  {page.items.map((listing) => (
                    <li key={listing.id}>
                      <ListingCard
                        listing={listing}
                        options={meta.options}
                        href={`/listings/${listing.id}`}
                        // Lets the detail page offer "Back to results" with these filters.
                        linkState={{ from: location.pathname + location.search }}
                      />
                    </li>
                  ))}
                </ul>
              )}

              <Pagination page={page.page} totalPages={page.totalPages} hrefFor={pageHref} />
            </>
          )}
        </section>
      </div>
    </div>
  )
}

function BrowseError({ error, onRetry, onClear }: { error: unknown; onRetry: () => void; onClear: () => void }) {
  // A 400 here means the URL has a value the API doesn't know (e.g. an old link to a
  // category that was removed). Retrying won't help; clearing the filters will.
  if (error instanceof ApiError && error.code === 'VALIDATION_ERROR') {
    return (
      <EmptyState
        icon="alert"
        title="Some filters in this link aren't valid any more"
        action={
          <button type="button" className="button button--secondary" onClick={onClear}>
            Clear search and filters
          </button>
        }
      >
        It may point to a category that no longer exists.
      </EmptyState>
    )
  }
  return <ErrorState title="We couldn't load listings" error={error} onRetry={onRetry} />
}
