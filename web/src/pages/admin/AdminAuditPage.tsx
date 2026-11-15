import { Link, useNavigate, useSearchParams } from 'react-router'
import { listAudit, type AuditItem } from '../../api/admin'
import type { ReportOptions } from '../../api/reports'
import { AdminHeader, RequireAdmin } from '../../components/admin/AdminShell'
import { Spinner } from '../../components/ui/Feedback'
import { Icon } from '../../components/ui/Icon'
import { Pagination } from '../../components/ui/Pagination'
import { SelectMenu } from '../../components/ui/SelectMenu'
import { EmptyState, ErrorState } from '../../components/ui/StateMessage'
import { formatDate } from '../../lib/format'
import { useDocumentTitle } from '../../lib/useDocumentTitle'
import { useLoader } from '../../lib/useLoader'

// The whole staff audit log, newest first. It can't be edited or deleted (a database
// trigger), so this page only reads. Filter by action; page in the URL.

export function AdminAuditPage() {
  useDocumentTitle('Admin: audit log')
  return <RequireAdmin>{(_profile, options) => <Audit options={options} />}</RequireAdmin>
}

function hrefFor(action: string, page: number) {
  const query = new URLSearchParams()
  if (action) query.set('action', action)
  if (page > 1) query.set('page', String(page))
  const text = query.toString()
  return `/admin/audit${text ? `?${text}` : ''}`
}

function Audit({ options }: { options: ReportOptions }) {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const labels = options.moderation?.actionLabels ?? {}
  const action = params.get('action') && labels[params.get('action')!] ? params.get('action')! : ''
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1)
  const { state, previousData, reload } = useLoader(`admin-audit:${action}:${page}`, () =>
    listAudit({ action: action || undefined, page }),
  )
  const data = state.status === 'ready' ? state.data : previousData

  return (
    <div className="container page">
      <AdminHeader intro="Every staff action, newest first. Entries can't be edited or deleted; a correction is a new entry." />

      <div className="admin-audit-filter">
        <SelectMenu
          label="Action"
          placeholder="All actions"
          options={[
            { value: '', label: 'All actions' },
            ...Object.entries(labels).map(([value, label]) => ({ value, label })),
          ]}
          value={action}
          onChange={(value) => navigate(hrefFor(value, 1), { replace: true })}
        />
      </div>

      {state.status === 'loading' && !data && (
        <p className="loading-inline" role="status">
          <Spinner /> Loading the audit log…
        </p>
      )}
      {state.status === 'error' && (
        <ErrorState title="We couldn't load the audit log" error={state.error} onRetry={reload} />
      )}

      {data && state.status !== 'error' && (
        <div
          aria-busy={state.status === 'loading'}
          className={state.status === 'loading' ? 'is-refreshing' : undefined}
        >
          {data.items.length === 0 ? (
            <EmptyState icon="clock" title={action ? 'No entries for this action' : 'Nothing recorded yet'}>
              {action ? undefined : 'Staff actions appear here as they happen.'}
            </EmptyState>
          ) : (
            <>
              <p className="small muted results-count">
                {data.total} {data.total === 1 ? 'entry' : 'entries'}
              </p>
              <ol className="admin-list audit-list">
                {data.items.map((item) => (
                  <li key={item.id}>
                    <AuditEntry item={item} />
                  </li>
                ))}
              </ol>
              <Pagination page={data.page} totalPages={data.totalPages} hrefFor={(p) => hrefFor(action, p)} />
            </>
          )}
        </div>
      )}
    </div>
  )
}

const TARGET_HREF: Record<string, (id: string) => string> = {
  listing: (id) => `/listings/${id}`,
  need: (id) => `/needs/${id}`,
}

function AuditEntry({ item }: { item: AuditItem }) {
  const href = TARGET_HREF[item.target.type]?.(item.target.id)
  const target = item.target.label ?? 'Not found'
  const changes = changeLines(item.details)
  return (
    <article className="card admin-row audit-entry">
      <span className="row-icon admin-row__lead" aria-hidden="true">
        <Icon name="clock" size={22} />
      </span>
      <div className="admin-row__main">
        <p className="audit-entry__what">
          <strong>{item.actionLabel}</strong>
          {' · '}
          {href ? <Link to={href}>{target}</Link> : target}
        </p>
        {item.reasonLabel && <p className="small">Reason: {item.reasonLabel}</p>}
        {changes.length > 0 && (
          <ul className="audit-entry__changes small">
            {changes.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
        {item.note && <p className="small moderation-note">Note: {item.note}</p>}
        <p className="small muted">
          {item.actor.displayName ?? 'Staff member'} ·{' '}
          <time dateTime={item.createdAt}>{formatDate(item.createdAt)}</time>
        </p>
      </div>
    </article>
  )
}

const CHANGE_WORDS: Record<string, string> = {
  status: 'Status',
  accountStatus: 'Account',
  role: 'Role',
  name: 'Name',
  description: 'Description',
  sortOrder: 'Order',
  isActive: 'Shown',
}

// { "role": ["member", "moderator"] } -> "Role: member → moderator". Only plain before/after
// pairs; ids and other internal details stay out.
function changeLines(details: unknown): string[] {
  if (!details || typeof details !== 'object') return []
  const words = (value: unknown) =>
    value === true ? 'yes' : value === false ? 'no' : value === null ? '(none)' : String(value)
  return Object.entries(details as Record<string, unknown>).flatMap(([key, value]) =>
    CHANGE_WORDS[key] && Array.isArray(value) && value.length === 2
      ? [`${CHANGE_WORDS[key]}: ${words(value[0])} → ${words(value[1])}`]
      : [],
  )
}
