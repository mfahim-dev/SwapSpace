import { useId, useRef } from 'react'
import { Link } from 'react-router'
import { labelFor, type ListingOptions } from '../../api/listings'
import type { Match } from '../../api/matches'
import { ListingMedia } from '../listings/ListingCard'
import { typeIcon } from '../listings/listingDisplay'
import { Spinner } from '../ui/Feedback'
import { Icon } from '../ui/Icon'
import { suggestionTitleId } from './suggestionIds'
import { Avatar } from '../ui/Avatar'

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

// One suggestion (DESIGN.md SUG-01), built on the listing card: same width, same media panel,
// and in a grid every card in a row has the same height with the actions at the bottom.
// Everything it says comes from the API (reason, "why" chips and sentences, mutual proof);
// the score is never shown. "Why this suggestion?" opens a dialog (SUG-02) so the card's size
// never changes. One link (the title) and two actions; no separate "View" button.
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
  const whyRef = useRef<HTMLDialogElement>(null)
  const whyId = useId()

  return (
    <article className="card card--interactive listing-card suggestion-card">
      {/* Same structure as listing cards: type on the art (top), what kind of suggestion it
          is on the art (bottom), the category above the title. */}
      <div className="listing-card__media-wrap">
        <ListingMedia type={listing.type} seed={listing.id} categorySlug={listing.category.slug} />
        <span className="media-badge">
          <Icon name={typeIcon(listing.type)} size={14} />
          {labelFor(options.types, listing.type)}
        </span>
        {/* Icon + words + colour, so the difference never relies on colour alone. */}
        {mutual ? (
          <span className="media-badge media-badge--bottom media-badge--offer">
            <Icon name="swap" size={14} />
            Mutual match
          </span>
        ) : (
          <span className="media-badge media-badge--bottom">
            <Icon name="lightbulb" size={14} />
            Relevant suggestion
          </span>
        )}
      </div>
      <div className="listing-card__body">
        <p className="listing-card__category" title={listing.category.name}>
          {listing.category.name}
        </p>

        <Heading className="listing-card__title">
          {/* Stretched link like listing cards: the whole card opens the listing; the buttons
              and links inside sit above it. */}
          <Link
            to={`/listings/${listing.id}`}
            state={{ from }}
            id={suggestionTitleId(match)}
            className="listing-card__link"
          >
            {listing.title}
          </Link>
        </Heading>

        <p className="suggestion-card__owner small">
          <Avatar name={listing.owner.displayName} fallback={'S'} photoUrl={listing.owner.photoUrl} size="sm" />
          {listing.owner.displayName ?? 'SwapSpace member'}
        </p>

        {/* Why it's here, in the need-amber "your need" box (DESIGN.md §2.3). In mixed lists
            (Home) the need's title is the point: one short label, the title on one line (cut
            with "…", full title on hover), and Open on its own line. Under a need's own heading
            the API's reason sentence is enough. */}
        {showNeed ? (
          <div className="suggestion-card__reason suggestion-card__reason--need">
            <Icon name="search" size={16} className="suggestion-card__reason-icon" />
            <div className="suggestion-card__reason-text">
              <p className="suggestion-card__reason-label">Matches your need</p>
              <p className="suggestion-card__need-title" title={match.need.title}>
                {match.need.title}
              </p>
              <Link to={`/needs/${match.need.id}`} className="suggestion-card__need-link">
                {/* The space stays outside the hidden span, or screen readers hear "Openyour". */}
                Open <span className="visually-hidden">your need “{match.need.title}”</span>
                <Icon name="arrowRight" size={14} />
              </Link>
            </div>
          </div>
        ) : (
          <p className="suggestion-card__reason">
            <Icon name="search" size={16} className="suggestion-card__reason-icon" />
            <span>{match.reason}</span>
          </p>
        )}

        {/* Compact bottom (user decision 2026-11-16): the main action, then two quiet links on
            one row. The "why" chips moved into the dialog, so the card stays near the size
            of a listing card at Browse width. */}
        <div className="suggestion-card__actions">
          <Link to={`/listings/${listing.id}/request`} className="button button--sm">
            Request exchange
          </Link>
          <div className="suggestion-card__links">
            <button type="button" className="link-button" onClick={() => whyRef.current?.showModal()}>
              Why this suggestion?
            </button>
            <button
              type="button"
              className="link-button suggestion-card__dismiss"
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
        </div>
      </div>

      {/* SUG-02: the full reasons. A native modal <dialog>: focus moves in, Esc closes it, and
          focus returns to the button afterwards. */}
      <dialog ref={whyRef} className="dialog" aria-labelledby={`${whyId}-title`}>
        <h2 id={`${whyId}-title`} className="dialog__title">
          Why “{listing.title}”?
        </h2>
        <div className="dialog__body">
          <p>{match.reason}.</p>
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
        </div>
        <div className="dialog__actions">
          <button type="button" className="button" onClick={() => whyRef.current?.close()}>
            Close
          </button>
        </div>
      </dialog>
    </article>
  )
}
