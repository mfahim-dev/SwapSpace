import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import type { MyProfile } from '../../api/me'
import { loadReportOptions, type ReportOptions } from '../../api/reports'
import { RequireSignedIn } from '../../auth/RequireSignedIn'
import { NotFoundPage } from '../../pages/NotFoundPage'
import { useLoader } from '../../lib/useLoader'
import { Spinner } from '../ui/Feedback'
import { EmptyState, ErrorState } from '../ui/StateMessage'

// The admin area's door (ADM-01–03 + audit). Same answers as the API: members get the
// ordinary "Page not found" (404), moderators are told it's for admins (403). Only for a good
// experience: every admin route checks the role again on the server.
export function RequireAdmin({ children }: { children: (profile: MyProfile, options: ReportOptions) => ReactNode }) {
  return (
    <RequireSignedIn>
      {(profile) =>
        !profile.viewerCan?.moderate ? (
          <NotFoundPage />
        ) : !profile.viewerCan.administer ? (
          <div className="container page">
            <EmptyState icon="lock" title="Admins only">
              Accounts, categories, campus spots, programmes and the audit log are managed by admins. Reports are in
              Moderation.
            </EmptyState>
          </div>
        ) : (
          <OptionsGate>{(options) => children(profile, options)}</OptionsGate>
        )
      }
    </RequireSignedIn>
  )
}

// Labels and reason lists for the admin forms (GET /report-options), loaded once per visit.
function OptionsGate({ children }: { children: (options: ReportOptions) => ReactNode }) {
  const { state, reload } = useLoader('report-options', loadReportOptions)
  if (state.status === 'loading') {
    return (
      <div className="container page">
        <p className="loading-inline" role="status">
          <Spinner /> Loading…
        </p>
      </div>
    )
  }
  if (state.status === 'error') {
    return (
      <div className="container page">
        <ErrorState title="We couldn't load the admin area" error={state.error} onRetry={reload} />
      </div>
    )
  }
  return <>{children(state.data)}</>
}

const SECTIONS = [
  { to: '/admin/users', label: 'Accounts' },
  { to: '/admin/categories', label: 'Categories' },
  { to: '/admin/spots', label: 'Campus spots' },
  { to: '/admin/programmes', label: 'Programmes' },
  { to: '/admin/audit', label: 'Audit log' },
] as const

// Title, one line about the section, and the sections as tabs (links, so the browser's
// back button and bookmarks work).
export function AdminHeader({ intro }: { intro: ReactNode }) {
  const { pathname } = useLocation()
  return (
    <>
      <div className="page-header">
        <h1>Admin</h1>
        <p className="muted">{intro}</p>
      </div>
      <nav className="tabs" aria-label="Admin sections">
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
