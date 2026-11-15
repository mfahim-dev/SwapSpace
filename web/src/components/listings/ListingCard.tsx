import { Link } from 'react-router'
import { labelFor, type Listing, type ListingOptions } from '../../api/listings'
import { formatShortDate } from '../../lib/format'
import { Icon } from '../ui/Icon'
import { statusBadge, typeIcon } from './listingDisplay'
import { PostArt } from './PostArt'
import { Avatar } from '../ui/Avatar'

// The fields a card needs. The create form's live preview passes a draft with the same shape.
export type ListingCardData = Pick<
  Listing,
  'type' | 'title' | 'description' | 'exchangeModes' | 'condition' | 'status' | 'owner' | 'createdAt'
> & {
  id?: string // seeds the card art; drafts and samples have none (the title is used instead)
  category: { name: string; slug?: string } | null
}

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
      {/* Media (DESIGN.md §6.4, §7): a fixed 16:10 frame on every card, so a grid keeps one
          rhythm. Listings have no photos yet, so it shows the category art (PostArt);
          decorative only, the text below says what the post is. */}
      <ListingMedia type={listing.type} seed={listing.id ?? listing.title} categorySlug={listing.category?.slug} />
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

// The card media on its own, shared with the suggestion card so both look the same.
export function ListingMedia({ type, seed, categorySlug }: { type: string; seed: string; categorySlug?: string }) {
  return <PostArt kind="offer" seed={seed} categorySlug={categorySlug} type={type} />
}
