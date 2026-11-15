import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { ApiError } from '../../api/client'
import {
  browseQuery,
  getListings,
  type BrowseFilters as Filters,
  type ListingMeta,
  type Page,
} from '../../api/listings'
import { getNeeds } from '../../api/needs'
import { RequireSignedIn } from '../../auth/RequireSignedIn'
import { BrowseFilters } from '../../components/listings/BrowseFilters'
import { ListingCard } from '../../components/listings/ListingCard'
import { ListingMetaGate } from '../../components/listings/ListingMetaGate'
import { NeedCard } from '../../components/listings/NeedCard'
import { Spinner } from '../../components/ui/Feedback'
import { Icon } from '../../components/ui/Icon'
import { Pagination } from '../../components/ui/Pagination'
import { Segmented } from '../../components/ui/Segmented'
import { SelectMenu } from '../../components/ui/SelectMenu'
import { EmptyState, ErrorState } from '../../components/ui/StateMessage'
import { activeFilterCount, hasAnyFilter, parseBrowseParams } from '../../lib/browseParams'
import { useDocumentTitle } from '../../lib/useDocumentTitle'
import { useSearchShortcutEnabled, useSlashFocuses } from '../../lib/searchShortcut'
import { useLoader } from '../../lib/useLoader'
import { useMediaQuery } from '../../lib/useMediaQuery'

// Used only if an older API doesn't send `sorts` yet.
const FALLBACK_SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
]

// What differs between browsing offers (listings) and needs; everything else is shared.
interface BrowseKind<T extends { id: string }> {
  path: '/listings' | '/needs'
  load: (filters: Filters) => Promise<Page<T>>
  renderItem: (item: T, meta: ListingMeta, linkState: unknown) => ReactNode
  intro: string
  typeLegend: string
  postTo: string
  postLabel: string
  noun: [singular: string, plural: string]
  emptyTitle: string
  emptyText: string
}

const LISTINGS_KIND: BrowseKind<Awaited<ReturnType<typeof getListings>>['items'][number]> = {
  path: '/listings',
  load: getListings,
  renderItem: (listing, meta, linkState) => (
    <ListingCard listing={listing} options={meta.options} href={`/listings/${listing.id}`} linkState={linkState} />
  ),
  intro: 'Books, notes and skills offered by students on campus.',
  typeLegend: 'Type',
  postTo: '/listings/new',
  postLabel: 'Post a listing',
  noun: ['listing', 'listings'],
  emptyTitle: 'Nothing posted yet',
  emptyText: 'Be the first to offer a book, your notes or a skill.',
}

const NEEDS_KIND: BrowseKind<Awaited<ReturnType<typeof getNeeds>>['items'][number]> = {
  path: '/needs',
  load: getNeeds,
  renderItem: (need, meta, linkState) => (
    <NeedCard need={need} options={meta.options} href={`/needs/${need.id}`} linkState={linkState} />
  ),
  intro: 'What students on campus are looking for. Maybe you can help.',
  typeLegend: 'Looking for',
  postTo: '/needs/new',
  postLabel: 'Post a need',
  noun: ['need', 'needs'],
  emptyTitle: 'No needs posted yet',
  emptyText: 'Looking for a book, notes or help? Ask for it.',
}

export function BrowsePage() {
  useDocumentTitle('Browse listings')
  return (
    <RequireSignedIn>
      {() => <ListingMetaGate>{(meta) => <Browse meta={meta} kind={LISTINGS_KIND} />}</ListingMetaGate>}
    </RequireSignedIn>
  )
}

export function BrowseNeedsPage() {
  useDocumentTitle('Browse needs')
  return (
    <RequireSignedIn>
      {() => <ListingMetaGate>{(meta) => <Browse meta={meta} kind={NEEDS_KIND} />}</ListingMetaGate>}
    </RequireSignedIn>
  )
}

// The search box keeps its own text while typing; it's sent on Enter / "Search".
// `key={filters.q}` on it resets the box whenever the URL's search changes (e.g. Clear all).
function SearchBox({ initial, onSearch }: { initial: string; onSearch: (q: string) => void }) {
  const [text, setText] = useState(initial)
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  // "/" jumps here (DESIGN.md §5), unless the student turned it off in the account menu.
  const shortcut = useSearchShortcutEnabled()
  useSlashFocuses(inputRef, shortcut)

  function submit(event: FormEvent) {
    event.preventDefault()
    onSearch(text.trim())
  }

  return (
    <form role="search" className="search-box" onSubmit={submit}>
      <label htmlFor={id} className="visually-hidden">
        Search listings
      </label>
      <div className="search-box__field">
        <Icon name="search" size={20} className="search-box__icon" />
        <input
          ref={inputRef}
          id={id}
          type="search"
          className={`input search-box__input${shortcut ? ' search-box__input--hinted' : ''}`}
          aria-keyshortcuts={shortcut ? '/' : undefined}
          placeholder="Search: e.g. SQL, calculator, Discrete Maths notes"
          maxLength={100}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        {/* Quiet reminder for keyboard users; hidden on touch-only devices, while typing, and
          when the shortcut is off. aria-keyshortcuts tells screen readers instead. */}
        {shortcut && (
          <span className="search-box__hint" aria-hidden="true">
            Press <kbd>/</kbd>
          </span>
        )}
      </div>
      <button type="submit" className="button">
        Search
      </button>
    </form>
  )
}

function Browse<T extends { id: string }>({ meta, kind }: { meta: ListingMeta; kind: BrowseKind<T> }) {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const filters = parseBrowseParams(params)
  const query = browseQuery(filters)
  const { state, previousData, reload } = useLoader(`browse:${kind.path}:${query}`, () => kind.load(filters))
  const filtersId = useId()
  const sheetRef = useRef<HTMLDialogElement>(null)
  const activeCount = activeFilterCount(filters)
  const canClear = hasAnyFilter(filters)
  // Phones (under 768px): the filters live in a bottom sheet behind a "Filters" button, so the
  // results start right under the search. Wider: the sidebar.
  const phone = useMediaQuery('(max-width: 47.99rem)')

  // Any filter change starts again at page 1. `replace` keeps the back button useful:
  // it goes back to where you came from, not through every chip you clicked.
  function change(changes: Partial<Filters>, { replace = true } = {}) {
    const next = { ...filters, ...changes, page: changes.page ?? 1 }
    setParams(browseQuery(next), { replace })
  }

  const clearAll = () => setParams('', { replace: false })
  const pageHref = (page: number) => {
    const qs = browseQuery({ ...filters, page })
    return `${kind.path}${qs ? `?${qs}` : ''}`
  }

  // While new results load, keep showing the previous ones (dimmed) instead of a blank page.
  const page = state.status === 'ready' ? state.data : previousData
  const loading = state.status === 'loading'
  // Switching between Listings and Needs keeps the search and filters (same vocabulary).
  const sameFilters = browseQuery({ ...filters, page: 1 })
  const tabTo = (path: string) => `${path}${sameFilters ? `?${sameFilters}` : ''}`

  return (
    <div className="container page">
      {/* Posting is the header's job; an empty result still offers it in context. */}
      <div className="page-header">
        <h1>Browse</h1>
        <p className="muted">{kind.intro}</p>
      </div>

      <Segmented
        label="What to browse"
        items={[
          { label: 'Listings', to: tabTo('/listings'), current: kind.path === '/listings' },
          { label: 'Needs', to: tabTo('/needs'), current: kind.path === '/needs' },
        ]}
      />

      <SearchBox
        key={filters.q ?? ''}
        initial={filters.q ?? ''}
        onSearch={(q) => change({ q: q || undefined }, { replace: false })}
      />

      <div className={`browse-layout${phone ? ' browse-layout--phone' : ''}`}>
        {phone ? (
          <>
            <button
              type="button"
              className="button button--secondary browse-filters-toggle"
              aria-haspopup="dialog"
              aria-controls={filtersId}
              onClick={() => sheetRef.current?.showModal()}
            >
              <Icon name="filter" size={18} />
              Filters
              {activeCount > 0 && (
                <span className="count-badge" aria-label={`${activeCount} on`}>
                  {activeCount}
                </span>
              )}
            </button>
            {/* Bottom sheet (native modal dialog: focus moves in, Esc closes, focus returns).
                Every change applies at once, so the results behind are already up to date. */}
            <dialog ref={sheetRef} className="dialog filters-sheet" aria-labelledby={`${filtersId}-title`}>
              <div className="filters-sheet__head">
                <h2 id={`${filtersId}-title`} className="filters-sheet__title">
                  Filters
                  {activeCount > 0 && <span className="count-badge">{activeCount}</span>}
                </h2>
                {canClear && (
                  <button type="button" className="link-button small" onClick={clearAll}>
                    Clear all
                  </button>
                )}
              </div>
              <div className="filters-sheet__body">
                <BrowseFilters
                  id={filtersId}
                  meta={meta}
                  filters={filters}
                  typeLegend={kind.typeLegend}
                  activeCount={activeCount}
                  canClear={canClear}
                  inSheet
                  onChange={(changes) => change(changes)}
                  onClear={clearAll}
                />
              </div>
              <div className="filters-sheet__foot">
                <button type="button" className="button button--block" onClick={() => sheetRef.current?.close()}>
                  {page ? `Show ${page.total} ${page.total === 1 ? kind.noun[0] : kind.noun[1]}` : 'Show results'}
                </button>
              </div>
            </dialog>
          </>
        ) : (
          <div className="browse-layout__filters">
            <BrowseFilters
              id={filtersId}
              meta={meta}
              filters={filters}
              typeLegend={kind.typeLegend}
              activeCount={activeCount}
              canClear={canClear}
              onChange={(changes) => change(changes)}
              onClear={clearAll}
            />
          </div>
        )}

        <section className="browse-results" aria-labelledby="results-heading" aria-busy={loading}>
          <h2 id="results-heading" className="visually-hidden">
            Results
          </h2>

          {state.status === 'error' && <BrowseError error={state.error} onRetry={reload} onClear={clearAll} />}

          {state.status !== 'error' && !page && (
            <p className="loading-inline" role="status">
              <Spinner /> Loading {kind.noun[1]}…
            </p>
          )}

          {state.status !== 'error' && page && (
            <>
              {/* Results header: the count on the left, Sort on the right. */}
              <div className="results-bar">
                <p className="small muted results-count" role="status">
                  {loading ? 'Updating…' : `${page.total} ${page.total === 1 ? kind.noun[0] : kind.noun[1]}`}
                  {filters.q && !loading && <> for “{filters.q}”</>}
                </p>
                {page.items.length > 0 && (
                  <div className="results-bar__sort">
                    <span className="small muted" aria-hidden="true">
                      Sort
                    </span>
                    <SelectMenu
                      label="Sort"
                      compact
                      placeholder="Newest first"
                      options={(meta.options.sorts ?? FALLBACK_SORTS).map((sort) => ({ ...sort, description: null }))}
                      value={filters.sort}
                      onChange={(sort) => change({ sort })}
                    />
                  </div>
                )}
              </div>

              {page.items.length === 0 ? (
                hasAnyFilter(filters) ? (
                  <EmptyState
                    icon="search"
                    title={`No ${kind.noun[1]} match`}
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
                    title={kind.emptyTitle}
                    action={
                      <Link to={kind.postTo} className="button">
                        <Icon name="plus" size={18} />
                        {kind.path === '/listings' ? 'Post the first listing' : 'Post the first need'}
                      </Link>
                    }
                  >
                    {kind.emptyText}
                  </EmptyState>
                )
              ) : (
                <ul className={`listing-grid listing-grid--browse${loading ? ' is-stale' : ''}`}>
                  {page.items.map((item) => (
                    // linkState lets the detail page offer "Back to results" with these filters.
                    <li key={item.id}>{kind.renderItem(item, meta, { from: location.pathname + location.search })}</li>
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
  return <ErrorState title="We couldn't load this page" error={error} onRetry={onRetry} />
}
