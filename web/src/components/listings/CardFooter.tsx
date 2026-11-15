import { useContext } from 'react'
import { AuthContext } from '../../auth/AuthContext'
import { formatShortDate } from '../../lib/format'
import { Avatar } from '../ui/Avatar'

interface CardFooterProps {
  owner: { id: string; displayName: string | null; photoUrl?: string | null }
  createdAt: string
  showOwner?: boolean
}

// The one-line footer of listing and need cards: who posted it and when. Your own posts say
// "You" with a small "Your post" tag. A long name is cut with "…" and the date ("11 Nov")
// keeps its own space, so the two never run into each other.
export function CardFooter({ owner, createdAt, showOwner = true }: CardFooterProps) {
  // Read the context directly (not useAuth): cards also render outside the app's provider,
  // e.g. in previews, and there nothing is "yours".
  const auth = useContext(AuthContext)
  const mine = auth?.session.status === 'signedIn' && auth.session.userId === owner.id
  return (
    <div className="listing-card__footer">
      {showOwner && (
        <span className="listing-card__owner">
          <Avatar name={owner.displayName} fallback={'S'} photoUrl={owner.photoUrl} size="sm" />
          <span className="listing-card__owner-name">{mine ? 'You' : (owner.displayName ?? 'SwapSpace member')}</span>
          {mine && <span className="tag tag--mine">Your post</span>}
        </span>
      )}
      <time className="listing-card__date small muted" dateTime={createdAt}>
        {formatShortDate(createdAt)}
      </time>
    </div>
  )
}
