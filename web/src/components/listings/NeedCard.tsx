import { Link } from 'react-router'
import { PostArt } from './PostArt'
import { labelFor, type ListingOptions } from '../../api/listings'
import type { Need } from '../../api/needs'
import { Icon } from '../ui/Icon'
import { statusBadge, typeIcon } from './listingDisplay'
import { CardFooter } from './CardFooter'

// The fields a card needs. The need form's live preview passes a draft of the same shape.
export type NeedCardData = Pick<
  Need,
  'title' | 'description' | 'desiredTypes' | 'acceptableModes' | 'status' | 'owner' | 'createdAt'
> & {
  id?: string // seeds the card art; samples have none (the title is used instead)
  category: { name: string; slug?: string } | null
}

interface NeedCardProps {
  need: NeedCardData
  options: ListingOptions
  href?: string
  linkState?: unknown
  showOwner?: boolean
  headingLevel?: 'h2' | 'h3'
}

// Same layout as ListingCard (shared CSS), with an amber "Need" pill so offers and needs
// are never confused, and "Would help" listing the kinds of offer the student wants.
export function NeedCard({
  need,
  options,
  href,
  linkState,
  showOwner = true,
  headingLevel: Heading = 'h3',
}: NeedCardProps) {
  const closed = need.status === 'closed'
  const badge = statusBadge(need.status)

  return (
    <article
      className={`card listing-card${href ? ' card--interactive' : ''}${closed ? ' listing-card--archived' : ''}`}
    >
      {/* Same 16:10 frame and structure as listing cards, in the coral need tint. */}
      <div className="listing-card__media-wrap">
        <PostArt
          kind="need"
          seed={need.id ?? need.title}
          categorySlug={need.category?.slug}
          type={need.desiredTypes[0] ?? 'physical_resource'}
        />
        <span className="media-badge media-badge--need">
          <Icon name="search" size={14} />
          Need
        </span>
        {closed && <span className={`media-badge media-badge--end media-badge--${badge.tone}`}>{badge.label}</span>}
      </div>
      <div className="listing-card__body">
        <p className="listing-card__category" title={need.category?.name}>
          {need.category?.name ?? 'No category yet'}
        </p>

        <Heading className="listing-card__title">
          {href ? (
            <Link to={href} state={linkState} className="listing-card__link">
              {need.title}
            </Link>
          ) : (
            need.title
          )}
        </Heading>

        <p className="listing-card__description">{need.description}</p>

        {(need.desiredTypes.length > 0 || need.acceptableModes.length > 0) && (
          <ul className="tag-list" aria-label="What would help">
            {need.desiredTypes.map((type) => (
              <li key={type} className="tag tag--with-icon">
                <Icon name={typeIcon(type)} size={13} />
                {labelFor(options.types, type)}
              </li>
            ))}
            {need.acceptableModes.map((mode) => (
              <li key={mode} className="tag tag--quiet">
                {labelFor(options.exchangeModes, mode)}
              </li>
            ))}
          </ul>
        )}

        <CardFooter owner={need.owner} createdAt={need.createdAt} showOwner={showOwner} />
      </div>
    </article>
  )
}
