import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { listReportCases, type ReportCaseRow } from '../../api/moderation'
import { loadReportOptions, type ReportOptions } from '../../api/reports'
import { ModerationHeader } from '../../components/moderation/ModerationHeader'
import { RequireStaff } from '../../components/moderation/RequireStaff'
import { TARGET_WORDS, targetName, targetStateBadge } from '../../components/moderation/moderationDisplay'
import { Spinner } from '../../components/ui/Feedback'
import { Icon } from '../../components/ui/Icon'
import { Pagination } from '../../components/ui/Pagination'
import { Segmented } from '../../components/ui/Segmented'
import { EmptyState, ErrorState } from '../../components/ui/StateMessage'
import { formatDate } from '../../lib/format'
import { useDocumentTitle } from '../../lib/useDocumentTitle'
import { useLoader } from '../../lib/useLoader'

// MOD-01 Moderation queue. One row per CASE (all reports on one listing, need or person),
// so a moderator decides once, not once per report. Status, type and page live in the URL.
// Reporters are never shown: the API doesn't send them.

const STATUSES = ['open', 'dismissed', 'resolved'] as const
type CaseStatus = (typeof STATUSES)[number]
const TYPES = [
  { value: '', label: 'All' },
  { value: 'listing', label: 'Listings' },
  { value: 'need', label: 'Needs' },
  { value: 'user', label: 'People' },
] as const

export function ModerationPage() {
  useDocumentTitle('Moderation')
  return (
    <RequireStaff>
      {() => <ModerationOptionsGate>{(options) => <Queue options={options} />}</ModerationOptionsGate>}
    </RequireStaff>
  )
}

// Labels and reason lists (GET /report-options), loaded once per visit. Shared with the appeals page.
export function ModerationOptionsGate({ children }: { children: (options: ReportOptions) => ReactNode }) {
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
        <ErrorState title="We couldn't load the moderation area" error={state.error} onRetry={reload} />
      </div>
    )
  }
  return <>{children(state.data)}</>
}

function hrefFor(status: CaseStatus, type: string, page: number) {
  const params = new URLSearchParams()
  if (status !== 'open') params.set('status', status)
  if (type) params.set('type', type)
  if (page > 1) params.set('page', String(page))
  const qs = params.toString()
  return `/moderation${qs ? `?${qs}` : ''}`
}

function Queue({ options }: { options: ReportOptions }) {
  const [params] = useSearchParams()
  const status: CaseStatus = STATUSES.find((s) => s === params.get('status')) ?? 'open'
  const type = TYPES.find((t) => t.value === params.get('type'))?.value ?? ''
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1)
  const { state, previousData, reload } = useLoader(`report-cases:${status}:${type}:${page}`, () =>
    listReportCases({ status, targetType: type || undefined, page }),
  )
  const statusLabel = (value: string) => options.statuses.find((s) => s.value === value)?.label ?? value
  const data = state.status === 'ready' ? state.data : previousData

  return (
    <div className="container page">
      <ModerationHeader intro="Reports from students, one row per post or person. Reporters are never shown, and every action you take is recorded with your name." />

      {/* Same pattern as Exchanges: the pill switch for the status, link chips for the type. */}
      <div className="list-toolbar">
        <Segmented
          label="Report status"
          items={STATUSES.map((s) => ({ label: statusLabel(s), to: hrefFor(s, type, 1), current: s === status }))}
        />
        <nav className="filter-chips" aria-label="What was reported">
          {TYPES.map((t) => (
            <Link
              key={t.value}
              to={hrefFor(status, t.value, 1)}
              className="filter-chip"
              aria-current={t.value === type ? 'page' : undefined}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      </div>

      {state.status === 'loading' && !data && (
        <p className="loading-inline" role="status">
          <Spinner /> Loading reports…
        </p>
      )}
      {state.status === 'error' && (
        <ErrorState title="We couldn't load the reports" error={state.error} onRetry={reload} />
      )}

      {data && state.status !== 'error' && (
        <div
          aria-busy={state.status === 'loading'}
          className={state.status === 'loading' ? 'is-refreshing' : undefined}
        >
          {data.items.length === 0 ? (
            <EmptyState icon={status === 'open' ? 'checkCircle' : 'list'} title={emptyTitle(status, data.total > 0)}>
              {status === 'open' && data.total === 0
                ? 'When students report a listing, a need or a person, it appears here.'
                : undefined}
            </EmptyState>
          ) : (
            <>
              <p className="small muted results-count" role="status">
                {data.total} {data.total === 1 ? 'case' : 'cases'}
              </p>
              <ul className="case-list">
                {data.items.map((row) => (
                  <li key={row.reportId}>
                    <CaseRow row={row} open={status === 'open'} />
                  </li>
                ))}
              </ul>
              <Pagination page={data.page} totalPages={data.totalPages} hrefFor={(p) => hrefFor(status, type, p)} />
            </>
          )}
        </div>
      )}
    </div>
  )
}

function emptyTitle(status: CaseStatus, pageOutOfRange: boolean): string {
  if (pageOutOfRange) return 'Nothing on this page'
  return status === 'open' ? 'No open reports' : status === 'dismissed' ? 'No dismissed reports' : 'No resolved reports'
}

function CaseRow({ row, open }: { row: ReportCaseRow; open: boolean }) {
  const words = TARGET_WORDS[row.targetType]
  const badge = targetStateBadge(row.target)
  return (
    // A row like the exchange rows: icon tile, title + facts, and the count on the right.
    <article className="card case-row">
      <span className="row-icon" aria-hidden="true">
        <Icon name={words.icon} size={22} />
      </span>
      <div className="case-row__main">
        <h2 className="case-row__title">
          {/* The whole card is clickable through this link (CSS stretches it). */}
          <Link to={`/moderation/reports/${row.reportId}`} className="case-row__link">
            {targetName(row.target)}
          </Link>
        </h2>
        <p className="case-row__facts">
          {words.label}
          {row.targetType !== 'user' && <> · By {row.target.owner.displayName ?? 'SwapSpace member'}</>}
          {' · '}
          {open ? `Waiting since ${formatDate(row.firstReportedAt)}` : `Last report ${formatDate(row.lastReportedAt)}`}
        </p>
        <ul className="case-row__reasons" aria-label="Reasons">
          {row.reasons.map((reason) => (
            <li key={reason.code} className="tag">
              {reason.label}
              {reason.count > 1 && (
                <span className="case-row__count">
                  {/* A non-breaking space: a normal one is dropped at the edge of a flex item. */}
                  {'\u00a0'}×{reason.count}
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>
      <div className="case-row__side">
        {badge && <span className={`badge badge--${badge.tone}`}>{badge.label}</span>}
        <span className="case-row__reports">
          {row.reportCount} {row.reportCount === 1 ? 'report' : 'reports'}
        </span>
      </div>
    </article>
  )
}
