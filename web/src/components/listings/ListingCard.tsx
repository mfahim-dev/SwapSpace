import { Link } from 'react-router'
import { labelFor, type Listing, type ListingOptions } from '../../api/listings'
import { Icon } from '../ui/Icon'
import { statusBadge, typeIcon } from './listingDisplay'
import { PostArt } from './PostArt'
import { CardFooter } from './CardFooter'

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
      {/* Media (DESIGN.md §6.4, §7): a fixed 16:10 frame on every card. The art is decorative;
          the type badge on it is real text (screen readers read it before the title). */}
      <div className="listing-card__media-wrap">
        <ListingMedia type={listing.type} seed={listing.id ?? listing.title} categorySlug={listing.category?.slug} />
        <span className="media-badge">
          <Icon name={typeIcon(listing.type)} size={14} />
          {listing.type ? labelFor(options.types, listing.type) : 'Type not chosen yet'}
        </span>
        {archived && <span className={`media-badge media-badge--end media-badge--${badge.tone}`}>{badge.label}</span>}
      </div>
      <div className="listing-card__body">
        {/* The category: one line above the title, cut with "…" (full name on hover). */}
        <p className="listing-card__category" title={listing.category?.name}>
          {listing.category?.name ?? 'No category yet'}
        </p>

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

        <CardFooter owner={listing.owner} createdAt={listing.createdAt} showOwner={showOwner} />
      </div>
    </article>
  )
}

// The card media on its own, shared with the suggestion card so both look the same.
export function ListingMedia({ type, seed, categorySlug }: { type: string; seed: string; categorySlug?: string }) {
  return <PostArt kind="offer" seed={seed} categorySlug={categorySlug} type={type} />
}
