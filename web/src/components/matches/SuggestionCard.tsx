import { Link } from 'react-router'
import { labelFor, type ListingOptions } from '../../api/listings'
import type { Match } from '../../api/matches'
import { initials } from '../../lib/initials'
import { Spinner } from '../ui/Feedback'
import { Icon } from '../ui/Icon'
import { typeIcon } from '../listings/listingDisplay'
import { suggestionTitleId } from './suggestionIds'

interface SuggestionCardProps {
  match: Match
  options: ListingOptions
  // Link to the need it's for (Home and other mixed lists). On a need's own page or under a
  // need's heading that link would only point at what's right above it.
  showNeed?: boolean
  from: string // where "Back" on the listing page should return to
  dismissing: boolean
  onDismiss: () => void
  headingLevel?: 'h2' | 'h3'
}

// One suggestion (DESIGN.md SUG-01). Everything it says comes from the API: the reason, the
// "why" chips and sentences, and whether it's a verified mutual match. The score is never
// shown. One link (the title) and two actions; no separate "View" button, because the title
// already opens the listing.
export function SuggestionCard({
  match,
  options,
  showNeed = false,
  from,
  dismissing,
  onDismiss,
  headingLevel: Heading = 'h3',
}: SuggestionCardProps) {
  const { listing } = match
  const mutual = match.kind === 'mutual' && match.mutual

  return (
    <article className="card suggestion-card">
      <div className="suggestion-card__top">
        {/* Icon + words + colour, so the difference never relies on colour alone. */}
        {mutual ? (
          <span className="badge badge--success">
            <Icon name="swap" size={14} />
            Mutual match
          </span>
        ) : (
          <span className="badge badge--neutral">
            <Icon name="lightbulb" size={14} />
            Relevant suggestion
          </span>
        )}
      </div>

      <div className="listing-card__meta">
        <span className={`type-pill type-pill--${listing.type}`}>
          <Icon name={typeIcon(listing.type)} size={14} />
          {labelFor(options.types, listing.type)}
        </span>
        <span className="listing-card__category">{listing.category.name}</span>
      </div>

      <Heading className="listing-card__title">
        <Link to={`/listings/${listing.id}`} state={{ from }} id={suggestionTitleId(match)}>
          {listing.title}
        </Link>
      </Heading>

      <p className="suggestion-card__owner small">
        <span className="avatar avatar--sm" aria-hidden="true">
          {initials(listing.owner.displayName, 'S')}
        </span>
        {listing.owner.displayName ?? 'SwapSpace member'}
        <span className="muted">
          {' '}
          · {listing.exchangeModes.map((mode) => labelFor(options.exchangeModes, mode)).join(', ')}
        </span>
      </p>

      {/* The reason already names the need, so it isn't repeated above; mixed lists (Home)
          add a link to it. Need accent icon = the "your need ⇄ offer" pair (DESIGN.md §2). */}
      <p className="suggestion-card__reason">
        <Icon name="search" size={16} className="suggestion-card__reason-icon" />
        <span>
          {match.reason}
          {showNeed && (
            <>
              {' · '}
              <Link to={`/needs/${match.need.id}`}>Open your need</Link>
            </>
          )}
        </span>
      </p>

      <ul className="tag-list" aria-label="Why it fits">
        {match.signals.map((signal) => (
          <li key={signal.code} className="tag tag--with-icon tag--fit">
            <Icon name="check" size={13} />
            {signal.label}
          </li>
        ))}
      </ul>

      <details className="suggestion-card__why">
        <summary>Why this suggestion?</summary>
        <ul className="check-list">
          {match.signals.map((signal) => (
            <li key={signal.code}>
              <Icon name="check" size={16} />
              {signal.detail}
            </li>
          ))}
          {mutual && (
            <li>
              <Icon name="swap" size={16} />
              {mutual.detail}, so you could help each other.
            </li>
          )}
        </ul>
        <p className="small muted">Suggestions are only ideas. Nothing is ever sent for you.</p>
      </details>

      <div className="suggestion-card__actions">
        <Link to={`/listings/${listing.id}/request`} className="button button--sm">
          Request exchange
        </Link>
        <button
          type="button"
          className="button button--ghost button--sm"
          onClick={onDismiss}
          disabled={dismissing}
          aria-label={`Not useful: hide “${listing.title}” from suggestions for “${match.need.title}”`}
        >
          {dismissing ? (
            <>
              <Spinner /> Hiding…
            </>
          ) : (
            'Not useful'
          )}
        </button>
      </div>
    </article>
  )
}
