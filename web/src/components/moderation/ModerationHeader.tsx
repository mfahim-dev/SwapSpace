import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router'

const SECTIONS = [
  { to: '/moderation', label: 'Reports' },
  { to: '/moderation/appeals', label: 'Appeals' },
  { to: '/moderation/photos', label: 'Photos' },
] as const

// Title, one line about the section, and the sections as tabs (links, so the back button
// and bookmarks work). Same pattern as the admin area's header.
export function ModerationHeader({ intro }: { intro: ReactNode }) {
  const { pathname } = useLocation()
  return (
    <>
      <div className="page-header">
        <h1>Moderation</h1>
        <p className="muted">{intro}</p>
      </div>
      <nav className="tabs" aria-label="Moderation sections">
        {SECTIONS.map((section) => (
          <Link
            key={section.to}
            to={section.to}
            className="tabs__tab"
            aria-current={pathname === section.to ? 'page' : undefined}
          >
            {section.label}
          </Link>
        ))}
      </nav>
    </>
  )
}
