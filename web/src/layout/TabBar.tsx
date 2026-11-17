import { Link, useLocation } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { Icon, type IconName } from '../components/ui/Icon'
import { useActionCount } from './useActionCount'

// Phones only (AppLayout mounts it under 768px): the main links as a bar at the bottom of the
// screen, where thumbs reach, like most phone apps. It replaces the header's second row of
// links, so the header is one thin row. Post sits in the middle as the one filled button.
// Same names, order and current-page rule as the header's links (DESIGN.md §14, 2026-11-18).
interface Tab {
  to: string
  label: string
  icon: IconName
  current: (pathname: string) => boolean
  ariaLabel?: string
}

const TABS: Tab[] = [
  { to: '/', label: 'Home', icon: 'home', current: (p) => p === '/' },
  {
    to: '/listings',
    label: 'Browse',
    icon: 'search',
    current: (p) => p === '/listings' || p === '/needs',
    ariaLabel: 'Browse listings and needs', // starts with the visible word (voice control)
  },
  { to: '/post', label: 'Post', icon: 'plus', current: (p) => p === '/post', ariaLabel: 'Post a listing or need' },
  { to: '/exchanges', label: 'Exchanges', icon: 'swap', current: (p) => p.startsWith('/exchanges') },
  { to: '/me/listings', label: 'My posts', icon: 'list', current: (p) => p === '/me/listings' || p === '/me/needs' },
]

export function TabBar() {
  const { pathname } = useLocation()
  const { session } = useAuth()
  const count = useActionCount(pathname, session.status === 'signedIn' ? session.userId : null)

  return (
    <nav className="tab-bar" aria-label="Main">
      <ul className="tab-bar__list">
        {TABS.map((tab) => {
          const isPost = tab.to === '/post'
          const badge = tab.to === '/exchanges' && count > 0
          return (
            <li key={tab.to}>
              <Link
                to={tab.to}
                className={`tab-bar__link${isPost ? ' tab-bar__link--post' : ''}`}
                aria-current={tab.current(pathname) ? 'page' : undefined}
                aria-label={tab.ariaLabel}
              >
                <span className="tab-bar__icon" aria-hidden="true">
                  <Icon name={tab.icon} size={22} />
                  {badge && <span className="tab-bar__badge">{count}</span>}
                </span>
                <span className="tab-bar__label">
                  {tab.label}
                  {badge && <span className="visually-hidden">, {count} waiting for you</span>}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
