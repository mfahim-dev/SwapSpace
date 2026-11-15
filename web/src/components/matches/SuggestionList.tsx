import { useRef, useState, type ReactNode } from 'react'
import type { ListingOptions } from '../../api/listings'
import { dismissMatch, getMatches, undoDismissMatch, type Match } from '../../api/matches'
import type { Page } from '../../api/listings'
import { errorMessage } from '../../lib/errorMessage'
import { useLoader } from '../../lib/useLoader'
import { Spinner } from '../ui/Feedback'
import { ErrorState } from '../ui/StateMessage'
import { SuggestionCard } from './SuggestionCard'
import { suggestionTitleId } from './suggestionIds'

interface SuggestionListProps {
  options: ListingOptions
  needId?: string // one need; without it, all my open needs
  page?: number
  limit: number
  showNeed?: boolean
  from: string // the current page, for the listing page's Back link
  empty: ReactNode // what to say when there's nothing to suggest
  headingLevel?: 'h2' | 'h3'
  // Rendered under the list with the loaded page (e.g. pagination, "See all 7").
  footer?: (page: Page<Match>) => ReactNode
}

type Status =
  { kind: 'dismissed'; match: Match } | { kind: 'restoring'; match: Match } | { kind: 'error'; message: string } | null

const keyOf = (match: Match) => `${match.need.id}:${match.listing.id}`

// Loads suggestions and handles "Not useful" + Undo (DESIGN.md §5: an inline role="status"
// line with Undo, because dismissing is reversible). A dismissed card disappears at once and
// comes back in the same place on Undo, without reloading the list.
export function SuggestionList({
  options,
  needId,
  page = 1,
  limit,
  showNeed = false,
  from,
  empty,
  headingLevel,
  footer,
}: SuggestionListProps) {
  const { state, previousData, reload } = useLoader(`matches:${needId ?? 'all'}:${page}:${limit}`, () =>
    getMatches({ needId, page, limit }),
  )
  const [hidden, setHidden] = useState<Set<string>>(() => new Set())
  const [busy, setBusy] = useState<string | null>(null)
  const [status, setStatus] = useState<Status>(null)
  const undoRef = useRef<HTMLButtonElement>(null)

  async function dismiss(match: Match) {
    setBusy(keyOf(match))
    setStatus(null)
    try {
      await dismissMatch(match.need.id, match.listing.id)
      setHidden((current) => new Set(current).add(keyOf(match)))
      setStatus({ kind: 'dismissed', match })
      // The card (and the button that had focus) is gone: move focus to Undo, so keyboard
      // and screen-reader users land on the way back.
      requestAnimationFrame(() => undoRef.current?.focus())
    } catch (err) {
      setStatus({ kind: 'error', message: `Couldn't hide it. ${errorMessage(err)}` })
    } finally {
      setBusy(null)
    }
  }

  async function undo(match: Match) {
    setStatus({ kind: 'restoring', match })
    try {
      await undoDismissMatch(match.need.id, match.listing.id)
      setHidden((current) => {
        const next = new Set(current)
        next.delete(keyOf(match))
        return next
      })
      setStatus(null)
      requestAnimationFrame(() => document.getElementById(suggestionTitleId(match))?.focus())
    } catch (err) {
      setStatus({ kind: 'error', message: `Couldn't bring it back. ${errorMessage(err)}` })
    }
  }

  const data = state.status === 'ready' ? state.data : previousData
  if (!data) {
    if (state.status === 'error') {
      return <ErrorState title="We couldn't load suggestions" error={state.error} onRetry={reload} />
    }
    return (
      <p className="loading-inline" role="status">
        <Spinner /> Finding suggestions…
      </p>
    )
  }

  const visible = data.items.filter((match) => !hidden.has(keyOf(match)))

  return (
    <div className="suggestion-list">
      {/* Always in the page (empty when quiet), so screen readers announce changes. */}
      <div
        role="status"
        className={status ? `status-line status-line--${status.kind === 'error' ? 'error' : 'success'}` : undefined}
      >
        {status?.kind === 'error' && status.message}
        {(status?.kind === 'dismissed' || status?.kind === 'restoring') && (
          <>
            <span>Hidden from suggestions for “{status.match.need.title}”.</span>
            <button
              ref={undoRef}
              type="button"
              className="status-line__action"
              onClick={() => void undo(status.match)}
              disabled={status.kind === 'restoring'}
            >
              {status.kind === 'restoring' ? 'Undoing…' : 'Undo'}
            </button>
          </>
        )}
      </div>

      {visible.length > 0 ? (
        <ul
          className={`listing-grid listing-grid--browse suggestion-grid${state.status === 'loading' ? ' is-stale' : ''}`}
          aria-busy={state.status === 'loading'}
        >
          {visible.map((match) => (
            <li key={keyOf(match)}>
              <SuggestionCard
                match={match}
                options={options}
                showNeed={showNeed}
                from={from}
                headingLevel={headingLevel}
                dismissing={busy === keyOf(match)}
                onDismiss={() => void dismiss(match)}
              />
            </li>
          ))}
        </ul>
      ) : (
        empty
      )}
      {footer?.(data)}
    </div>
  )
}
