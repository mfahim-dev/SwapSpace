import { Link } from 'react-router'
import { labelFor, type Listing, type ListingOptions } from '../../api/listings'
import { formatShortDate } from '../../lib/format'
import { Icon } from '../ui/Icon'
import { mediaSurface, statusBadge, typeIcon } from './listingDisplay'
import { Avatar } from '../ui/Avatar'

// The fields a card needs. The create form's live preview passes a draft with the same shape.
export type ListingCardData = Pick<
  Listing,
  'type' | 'title' | 'description' | 'exchangeModes' | 'condition' | 'status' | 'owner' | 'createdAt'
> & { category: { name: string } | null }

interface ListingCardProps {
  listing: ListingCardData
  options: ListingOptions
  href?: string // without it the card isn't a link (e.g. the preview)
  linkState?: unknown // passed to the next page (e.g. where "Back to results" should go)
  showOwner?: boolean
  headingLevel?: 'h2' | 'h3'
}

export function ListingCard({
  listing,
  options,
  href,
  linkState,
  showOwner = true,
  headingLevel: Heading = 'h3',
}: ListingCardProps) {
  const archived = listing.status === 'archived'
  const badge = statusBadge(listing.status)

  return (
    <article
      className={`card listing-card${href ? ' card--interactive' : ''}${archived ? ' listing-card--archived' : ''}`}
    >
      {/* Media panel (DESIGN.md §6, 2026-11-10): one 132px panel on every listing card, so a
          grid keeps one rhythm. The owner's own photo goes here once listing photos exist;
          until then the fallback: a soft surface with the type icon. Decorative only (the
          type pill below names the type), so hidden from screen readers. */}
      <ListingMedia type={listing.type} />
      <div className="listing-card__body">
        <div className="listing-card__meta">
          <span className={`type-pill type-pill--${listing.type}`}>
            <Icon name={typeIcon(listing.type)} size={14} />
            {listing.type ? labelFor(options.types, listing.type) : 'Type not chosen yet'}
          </span>
          <span className="listing-card__category">{listing.category?.name ?? 'No category yet'}</span>
          {archived && <span className={`badge badge--${badge.tone} listing-card__status`}>{badge.label}</span>}
        </div>

        <Heading className="listing-card__title">
          {/* "Stretched link": the whole card is clickable, but only the title is the link,
            so screen readers hear one clear link name instead of the whole card's text. */}
          {href ? (
            <Link to={href} state={linkState} className="listing-card__link">
              {listing.title}
            </Link>
          ) : (
            listing.title
          )}
        </Heading>

        <p className="listing-card__description">{listing.description}</p>

        {(listing.exchangeModes.length > 0 || listing.condition) && (
          <ul className="tag-list" aria-label="Exchange details">
            {listing.exchangeModes.map((mode) => (
              <li key={mode} className="tag">
                {labelFor(options.exchangeModes, mode)}
              </li>
            ))}
            {listing.condition && (
              <li className="tag tag--quiet">Condition: {labelFor(options.conditions, listing.condition)}</li>
            )}
          </ul>
        )}

        <div className="listing-card__footer">
          {showOwner && (
            <span className="listing-card__owner">
              <Avatar name={listing.owner.displayName} fallback={'S'} photoUrl={listing.owner.photoUrl} size="sm" />
              <span className="listing-card__owner-name">{listing.owner.displayName ?? 'SwapSpace member'}</span>
            </span>
          )}
          <span className="small muted">Posted {formatShortDate(listing.createdAt)}</span>
        </div>
      </div>
    </article>
  )
}

// The card media panel on its own, shared with the suggestion card so both look the same.
export function ListingMedia({ type }: { type: string }) {
  return (
    <div className={`listing-card__media listing-card__media--${mediaSurface(type)}`} aria-hidden="true">
      <Icon name={typeIcon(type)} size={44} strokeWidth={1.5} />
    </div>
  )
}
