import { Link } from 'react-router'
import type { Exchange } from '../../api/exchanges'
import { labelFor, type ListingOptions } from '../../api/listings'
import { relativeDay } from '../../lib/campusTime'
import { Icon } from '../ui/Icon'
import { PostArt } from '../listings/PostArt'
import { ExchangeStatusBadge } from './exchangeDisplay'
import { directionText, type ExchangeMeta } from './exchangeText'

// One exchange in a list (Exchanges page, Home). The whole row is clickable through the
// title link (stretched link), so screen readers hear one clear link per row.
export function ExchangeRow({ exchange, meta }: { exchange: Exchange; meta: ExchangeMeta }) {
  const { nextStep } = exchange
  const yourMove = nextStep.who === 'you'
  const timeZone = meta.exchange.limits.meeting.timeZone
  const modeLabel = labelFor((meta.options as ListingOptions).exchangeModes, exchange.mode)

  return (
    <li className={`exchange-row${yourMove ? ' exchange-row--your-move' : ''}`}>
      {/* The same art as the listing's card (decorative). The exchange doesn't carry the
          listing's category, so the icon is the type's; the colours and variation match. */}
      <PostArt kind="offer" size="thumb" seed={exchange.listing.id} type={exchange.listing.type} />
      <div className="exchange-row__main">
        <p className="exchange-row__title">
          <Link to={`/exchanges/${exchange.id}`} className="exchange-row__link">
            {exchange.listing.title}
          </Link>
        </p>
        <p className="exchange-row__meta">
          {directionText(exchange)} · {modeLabel} ·{' '}
          <span className="exchange-row__when">{relativeDay(exchange.updatedAt, timeZone)}</span>
        </p>
        {nextStep.who !== 'nobody' && (
          <p className={`exchange-row__next${yourMove ? ' is-yours' : ''}`}>
            {yourMove ? (
              <>
                <Icon name="arrowRight" size={16} />
                <span>
                  <strong>Your move:</strong> {nextStep.label}
                </span>
              </>
            ) : (
              <span>{nextStep.label}</span>
            )}
          </p>
        )}
      </div>
      <div className="exchange-row__status">
        <ExchangeStatusBadge status={exchange.status} options={meta.exchange} />
      </div>
    </li>
  )
}
