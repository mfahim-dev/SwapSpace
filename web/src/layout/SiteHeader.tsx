import { Link, useLocation } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { Icon, LogoMark } from '../components/ui/Icon'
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
          {session.status === 'signedIn' && (
            <>
              <Link to="/profile" className="user-chip" aria-label="Your profile">
                <span className="avatar" aria-hidden="true">
                  {initials(profile?.displayName, session.email)}
                </span>
                <span className="user-chip__name">{profile?.displayName ?? session.email}</span>
              </Link>
              <button type="button" className="button button--ghost" onClick={() => void signOut()}>
                <Icon name="logout" size={18} />
                Log out
              </button>
            </>
          )}
          {session.status === 'signedOut' && (
            <>
              {pathname !== '/login' && (
                <Link to="/login" className="button button--ghost">
                  Log in
                </Link>
              )}
              {pathname !== '/signup' && (
                <Link to="/signup" className="button">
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
