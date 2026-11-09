import { Link, useLocation } from 'react-router'
import { getExchangeSummary } from '../api/exchanges'
import { useAuth } from '../auth/AuthContext'
import { ThemeToggle } from '../components/ThemeToggle'
import { Icon, LogoMark } from '../components/ui/Icon'
import { emailName } from '../lib/displayEmail'
import { initials } from '../lib/initials'
import { useLoader } from '../lib/useLoader'

// Header (DESIGN.md §9): logo · text links in the middle · actions on the right.
// Below 768px the links move to a second row (CSS), so nothing overflows and every link
// keeps its full name. (Phone-specific layouts are deferred, DESIGN.md §4.)
export function SiteHeader() {
  const { session, account, signOut } = useAuth()
  const { pathname } = useLocation()
  const profile = account.status === 'ready' ? account.profile : null
  const current = (...paths: string[]) => (paths.includes(pathname) ? ('page' as const) : undefined)
  const userId = session.status === 'signedIn' ? session.userId : null

  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <Link to="/" className="brand" aria-label="SwapSpace home">
          <LogoMark />
          <span className="brand__name">SwapSpace</span>
        </Link>

        {session.status === 'signedIn' && (
          <nav className="site-nav" aria-label="Main">
            <ul className="site-nav__links">
              <li>
                <Link to="/" className="nav-link" aria-current={current('/')}>
                  Home
                </Link>
              </li>
              <li>
                {/* The accessible name starts with the visible word, so voice users can say "Browse". */}
                <Link
                  to="/listings"
                  className="nav-link"
                  aria-label="Browse listings and needs"
                  aria-current={current('/listings', '/needs')}
                >
                  Browse
                </Link>
              </li>
              <li>
                <ExchangesLink pathname={pathname} userId={userId} />
              </li>
              <li>
                <Link to="/me/listings" className="nav-link" aria-current={current('/me/listings', '/me/needs')}>
                  My posts
                </Link>
              </li>
            </ul>
          </nav>
        )}
        {session.status === 'signedOut' && pathname === '/' && (
          <nav className="site-nav" aria-label="Main">
            <ul className="site-nav__links">
              <li>
                <a href="#how" className="nav-link">
                  How it works
                </a>
              </li>
              <li>
                <a href="#trust" className="nav-link">
                  Trust and safety
                </a>
              </li>
            </ul>
          </nav>
        )}

        <div className="site-header__actions">
          {session.status === 'signedIn' && (
            <Link
              to="/post"
              className="button button--sm"
              aria-label="Post a listing or need"
              aria-current={current('/post')}
            >
              <Icon name="plus" size={18} />
              Post
            </Link>
          )}
          <ThemeToggle />
          {session.status === 'signedIn' && (
            <>
              <Link
                to="/profile"
                className="avatar-link"
                aria-label="Your profile"
                title={profile?.displayName ?? emailName(session.email)}
              >
                <span className="avatar" aria-hidden="true">
                  {initials(profile?.displayName, emailName(session.email))}
                </span>
              </Link>
              <button
                type="button"
                className="icon-button"
                onClick={() => void signOut()}
                aria-label="Log out"
                title="Log out"
              >
                <Icon name="logout" size={18} />
              </button>
            </>
          )}
          {session.status === 'signedOut' && (
            <>
              {pathname !== '/login' && (
                <Link to="/login" className="button button--ghost button--sm">
                  Log in
                </Link>
              )}
              {pathname !== '/signup' && (
                <Link to="/signup" className="button button--sm">
                  Join with campus email
                </Link>
              )}
            </>
          )}
        </div>
      </div>
    </header>
  )
}

// "Exchanges" with a count of exchanges waiting for me (from GET /exchange-requests/summary,
// the same rule as every "Your move" label). Refreshed on every page change; if it fails
// the link simply shows no count.
function ExchangesLink({ pathname, userId }: { pathname: string; userId: string | null }) {
  const { state, previousData } = useLoader(`summary:${userId}:${pathname}`, () =>
    userId ? getExchangeSummary() : Promise.resolve(null),
  )
  // Keep the last count while the next one loads, so the badge doesn't flicker.
  const summary = state.status === 'ready' ? state.data : previousData
  const count = summary?.needsAction.total ?? 0
  return (
    <Link to="/exchanges" className="nav-link" aria-current={pathname.startsWith('/exchanges') ? 'page' : undefined}>
      Exchanges
      {count > 0 && (
        <span className="nav-badge">
          {count}
          <span className="visually-hidden"> waiting for you</span>
        </span>
      )}
    </Link>
  )
}
