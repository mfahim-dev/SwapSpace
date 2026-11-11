import { Link } from 'react-router'
import { Icon } from './Icon'

interface ProfileSetupCardProps {
  missing: string // "a display name and your campus"
  why: string // one sentence about why this screen needs it
  title?: string
}

// "Finish your profile first", shown INSTEAD of a form the API would refuse (DESIGN.md §7.4),
// so nobody fills in a whole form and then fails on submit.
export function ProfileSetupCard({ missing, why, title }: ProfileSetupCardProps) {
  return (
    <section className="card setup-card" aria-labelledby="profile-setup-heading">
      <div className="setup-card__text">
        <span className="feature__icon">
          <Icon name="user" size={22} />
        </span>
        <div>
          <h2 id="profile-setup-heading">{title ?? `Add ${missing} first`}</h2>
          <p>{why}</p>
        </div>
      </div>
      <Link to="/profile" className="button">
        Set up profile
        <Icon name="arrowRight" size={18} />
      </Link>
    </section>
  )
}
