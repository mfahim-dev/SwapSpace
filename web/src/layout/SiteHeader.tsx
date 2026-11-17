import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { ThemeToggle } from '../components/ThemeToggle'
import { UserMenu } from './UserMenu'
import { BrandLockup, BrandMark } from '../components/ui/BrandLogo'
import { Icon } from '../components/ui/Icon'
import { emailName } from '../lib/displayEmail'
import { initials } from '../lib/initials'
import { PHONE_QUERY, useMediaQuery } from '../lib/useMediaQuery'
import { useActionCount } from './useActionCount'

// Header (DESIGN.md v3 §6.10): sticky and blurred; brand tile · links · actions on the right.
// Its bottom line appears after 8px of scroll. On phones (under 768px) the signed-in links
// and Post live in the bottom tab bar (TabBar.tsx), so the header is one thin row there.
// Only one of the two is mounted at a time, so there is always exactly one "Main" nav.
function useScrolled(offset = 8) {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    let frame = 0
    const check = () => {
      frame = 0
      setScrolled(window.scrollY > offset)
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(check)
    }
    check()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [offset])
  return scrolled
}

export function SiteHeader() {
  const scrolled = useScrolled()
  const { session, account, signOut } = useAuth()
  const { pathname } = useLocation()
  const profile = account.status === 'ready' ? account.profile : null
  const current = (...paths: string[]) => (paths.includes(pathname) ? ('page' as const) : undefined)
  const userId = session.status === 'signedIn' ? session.userId : null
  const phone = useMediaQuery(PHONE_QUERY)

  return (
    <header className={`site-header${scrolled ? ' is-scrolled' : ''}`}>
      <div className="container site-header__inner">
        <Link to="/" className="brand" aria-label="SwapSpace home">
          {/* The full lockup; on small phones only the mark, so Post and the avatar still fit. */}
          <BrandLockup className="brand__lockup" alt="SwapSpace" />
          <BrandMark className="brand__compact" alt="SwapSpace" />
        </Link>

        {session.status === 'signedIn' && !phone && (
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
          <nav className="site-nav site-nav--sections" aria-label="Sections">
            <ul className="site-nav__links">
              <li>
                <a href="#what" className="nav-link">
                  What you can exchange
                </a>
              </li>
              <li>
                <a href="#how" className="nav-link">
                  How it works
                </a>
              </li>
              <li>
                <a href="#trust" className="nav-link">
                  Trust
                </a>
              </li>
            </ul>
          </nav>
        )}

        <div className="site-header__actions">
          {session.status === 'signedIn' && !phone && (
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
          {/* Signed in, left to right: Post, light/dark, avatar (the account menu). */}
          {session.status === 'signedIn' && <ThemeToggle />}
          {session.status === 'signedIn' && (
            <UserMenu
              name={profile?.displayName ?? emailName(session.email)}
              email={session.email}
              initials={initials(profile?.displayName, emailName(session.email))}
              photoUrl={profile?.photo?.url ?? null}
              canModerate={profile?.viewerCan?.moderate ?? false}
              canAdminister={profile?.viewerCan?.administer ?? false}
              onSignOut={() => void signOut()}
            />
          )}
          {/* Theme is always reachable, including during the brief auth "loading" state. */}
          {session.status !== 'signedIn' && <ThemeToggle />}
          {session.status === 'signedOut' && (
            <>
              {pathname !== '/login' && (
                <Link to="/login" className="site-header__login">
                  Log in
                </Link>
              )}
              {pathname !== '/signup' && (
                // Short on screen; the full name starts with the visible word (voice control).
                <Link to="/signup" className="button button--sm" aria-label="Join with campus email">
                  Join
                </Link>
              )}
            </>
          )}
        </div>
      </div>
    </header>
  )
}

// "Exchanges" with a count of exchanges waiting for me (useActionCount).
function ExchangesLink({ pathname, userId }: { pathname: string; userId: string | null }) {
  const count = useActionCount(pathname, userId)
  return (
    <Link to="/exchanges" className="nav-link" aria-current={pathname.startsWith('/exchanges') ? 'page' : undefined}>
      Exchanges
      {count > 0 && (
        <>
          {' '}
          <span className="nav-badge">
            {count} <span className="visually-hidden">waiting for you</span>
          </span>
        </>
      )}
    </Link>
  )
}
