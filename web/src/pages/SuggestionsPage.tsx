import { Link, useSearchParams } from 'react-router'
import type { ListingMeta } from '../api/listings'
import { getMyNeeds } from '../api/needs'
import { RequireSignedIn } from '../auth/RequireSignedIn'
import { ListingMetaGate } from '../components/listings/ListingMetaGate'
import { SuggestionList } from '../components/matches/SuggestionList'
import { Spinner } from '../components/ui/Feedback'
import { Icon } from '../components/ui/Icon'
import { Pagination } from '../components/ui/Pagination'
import { EmptyState, ErrorState } from '../components/ui/StateMessage'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { useLoader } from '../lib/useLoader'

// How many suggestions each need shows here; the rest are on that need's own page.
const PER_NEED = 3

// SUG-01: suggestions grouped by my open needs ("For your need: …"). Each need loads its own
// top few, so a need with many fits can't push the others off the page.
export function SuggestionsPage() {
  useDocumentTitle('Suggestions')
  return (
    <RequireSignedIn>
      {() => <ListingMetaGate>{(meta) => <Suggestions meta={meta} />}</ListingMetaGate>}
    </RequireSignedIn>
  )
}

function Suggestions({ meta }: { meta: ListingMeta }) {
  const [params] = useSearchParams()
  const page = Math.max(1, Number(params.get('page')) || 1)
  const { state, reload } = useLoader(`my-open-needs:${page}`, () => getMyNeeds({ status: 'open', page }))
  const from = page > 1 ? `/suggestions?page=${page}` : '/suggestions'

  return (
    <div className="container page">
      <div className="page-header">
        <h1>Suggestions</h1>
        <p className="muted">
          Offers on campus that fit your open needs, with the reasons why. They're only ideas: nothing is ever sent for
          you.
        </p>
      </div>

      {state.status === 'loading' && (
        <p className="loading-inline" role="status">
          <Spinner /> Loading your needs…
        </p>
      )}
      {state.status === 'error' && (
        <ErrorState title="We couldn't load your needs" error={state.error} onRetry={reload} />
      )}
      {state.status === 'ready' &&
        (state.data.items.length === 0 ? (
          <EmptyState
            icon="search"
            title="Post a need to get suggestions"
            action={
              <Link to="/needs/new" className="button">
                <Icon name="plus" size={18} />
                Post a need
              </Link>
            }
          >
            Say what you're looking for, and we'll show offers from other students that fit it.
          </EmptyState>
        ) : (
          <>
            <div className="suggestion-groups">
              {state.data.items.map((need) => (
                <section key={need.id} className="home-section" aria-labelledby={`need-${need.id}`}>
                  <div className="section-head">
                    <h2 id={`need-${need.id}`} className="section-head__title suggestion-group__title">
                      <span className="type-pill type-pill--need">
                        <Icon name="search" size={13} />
                        Your need
                      </span>
                      <Link to={`/needs/${need.id}`}>{need.title}</Link>
                    </h2>
                  </div>
                  <SuggestionList
                    options={meta.options}
                    needId={need.id}
                    limit={PER_NEED}
                    from={from}
                    empty={<p className="muted">No suggestions yet. We'll show offers here as students post them.</p>}
                    footer={(result) =>
                      result.total > PER_NEED && (
                        <Link to={`/needs/${need.id}`} className="text-link">
                          See all {result.total} for this need <Icon name="arrowRight" size={16} />
                        </Link>
                      )
                    }
                  />
                </section>
              ))}
            </div>
            <Pagination
              page={state.data.page}
              totalPages={state.data.totalPages}
              hrefFor={(n) => (n > 1 ? `/suggestions?page=${n}` : '/suggestions')}
            />
          </>
        ))}
    </div>
  )
}
