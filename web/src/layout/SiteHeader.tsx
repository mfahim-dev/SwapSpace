import { Link, useLocation } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { ThemeToggle } from '../components/ThemeToggle'
import { Icon, LogoMark } from '../components/ui/Icon'
import { emailName } from '../lib/displayEmail'
import { initials } from '../lib/initials'

export function SiteHeader() {
  const { session, account, signOut } = useAuth()
  const { pathname } = useLocation()
  const profile = account.status === 'ready' ? account.profile : null

  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <Link to="/" className="brand" aria-label="SwapSpace home">
          <LogoMark />
          <span>SwapSpace</span>
        </Link>

        <nav className="site-nav" aria-label="Account">
          <ThemeToggle />
          {session.status === 'signedIn' && (
            <>
              <Link to="/profile" className="user-chip" aria-label="Your profile">
                <span className="avatar" aria-hidden="true">
                  {initials(profile?.displayName, emailName(session.email))}
                </span>
                <span className="user-chip__name">{profile?.displayName ?? emailName(session.email)}</span>
              </Link>
              <button
                type="button"
                className="button button--ghost button--sm"
                onClick={() => void signOut()}
                aria-label="Log out"
              >
                <Icon name="logout" size={18} />
                <span className="nav-label-wide">Log out</span>
              </button>
            </>
          )}
          {session.status === 'signedOut' && (
            <>
              {pathname !== '/login' && (
                // On narrow phones there's only room for one button; "Sign up" wins and
                // every page that hides this one offers "Log in" in its own content.
                <Link
                  to="/login"
                  className={`button button--ghost button--sm${pathname !== '/signup' ? ' nav-optional' : ''}`}
                >
                  Log in
                </Link>
              )}
              {pathname !== '/signup' && (
                <Link to="/signup" className="button button--sm">
                  Sign up
                </Link>
              )}
            </>
          )}
        </nav>
      </div>
    </header>
  )
}
