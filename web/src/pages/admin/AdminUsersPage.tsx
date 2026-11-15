import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { listUsers, transferSuperAdmin, updateUser, type AdminUser } from '../../api/admin'
import type { MyProfile } from '../../api/me'
import type { ReportOptions } from '../../api/reports'
import { useAuth } from '../../auth/AuthContext'
import { AdminHeader, RequireAdmin } from '../../components/admin/AdminShell'
import { ReasonNoteFields } from '../../components/admin/ReasonNoteFields'
import { Spinner } from '../../components/ui/Feedback'
import { FormDialog } from '../../components/ui/FormDialog'
import { Icon } from '../../components/ui/Icon'
import { Pagination } from '../../components/ui/Pagination'
import { Avatar } from '../../components/ui/Avatar'
import { Segmented } from '../../components/ui/Segmented'
import { EmptyState, ErrorState } from '../../components/ui/StateMessage'
import { displayEmail } from '../../lib/displayEmail'
import { errorMessage } from '../../lib/errorMessage'
import { fieldErrorsOf } from '../../lib/fieldErrors'
import { formatDate } from '../../lib/format'
import { useDocumentTitle } from '../../lib/useDocumentTitle'
import { useLoader } from '../../lib/useLoader'

// ADM-01 Accounts. Search by registration number, email or name; filter by role and status
// (all in the URL). The buttons on each account are exactly what the API's viewerCan allows:
// nothing on your own account or on the super admin's, and only the super admin can make,
// change or suspend admins.

const ROLE_FILTERS = [
  { value: '', label: 'Everyone' },
  { value: 'member', label: 'Members' },
  { value: 'moderator', label: 'Moderators' },
  { value: 'admin', label: 'Admins' },
] as const
const STATUS_FILTERS = [
  { value: '', label: 'Any status' },
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
] as const

export function AdminUsersPage() {
  useDocumentTitle('Admin: accounts')
  return <RequireAdmin>{(profile, options) => <Users profile={profile} options={options} />}</RequireAdmin>
}

function hrefFor(params: { q?: string; role?: string; status?: string; page?: number }) {
  const query = new URLSearchParams()
  if (params.q) query.set('q', params.q)
  if (params.role) query.set('role', params.role)
  if (params.status) query.set('status', params.status)
  if (params.page && params.page > 1) query.set('page', String(params.page))
  const text = query.toString()
  return `/admin/users${text ? `?${text}` : ''}`
}

type Kind = 'role' | 'suspend' | 'reinstate' | 'superAdmin'

function Users({ profile, options }: { profile: MyProfile; options: ReportOptions }) {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { reloadAccount } = useAuth()
  const q = params.get('q') ?? ''
  const role = ROLE_FILTERS.find((f) => f.value === params.get('role'))?.value ?? ''
  const status = STATUS_FILTERS.find((f) => f.value === params.get('status'))?.value ?? ''
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1)
  const { state, previousData, reload, setData } = useLoader(`admin-users:${q}:${role}:${status}:${page}`, () =>
    listUsers({ q: q || undefined, role: role || undefined, status: status || undefined, page }),
  )
  const data = state.status === 'ready' ? state.data : previousData
  const [search, setSearch] = useState(q)
  const [dialog, setDialog] = useState<{ kind: Kind; user: AdminUser } | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const roleLabel = (value: string) => options.moderation?.roles?.find((r) => r.value === value)?.label ?? value
  const superAdminLabel = options.moderation?.superAdminLabel ?? 'Super admin'

  function submitSearch(event: FormEvent) {
    event.preventDefault()
    navigate(hrefFor({ q: search.trim(), role, status }))
  }

  return (
    <div className="container page">
      <AdminHeader intro="Accounts on SwapSpace. Every change needs a reason and is recorded with your name." />

      {/* The same pill search field as Browse. */}
      <form className="search-box" role="search" onSubmit={submitSearch}>
        <label className="visually-hidden" htmlFor="admin-user-search">
          Search accounts
        </label>
        <div className="search-box__field">
          <Icon name="search" size={20} className="search-box__icon" />
          <input
            id="admin-user-search"
            className="input search-box__input"
            type="search"
            placeholder="Registration number, email or name"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <button type="submit" className="button">
          Search
        </button>
      </form>

      {/* Same pattern as Exchanges: the pill switch for the role, link chips for the status. */}
      <div className="list-toolbar">
        <Segmented
          label="Role"
          items={ROLE_FILTERS.map((f) => ({
            label: f.label,
            to: hrefFor({ q, role: f.value, status }),
            current: f.value === role,
          }))}
        />
        <nav className="filter-chips" aria-label="Status">
          {STATUS_FILTERS.map((f) => (
            <Link
              key={f.value}
              to={hrefFor({ q, role, status: f.value })}
              className="filter-chip"
              aria-current={f.value === status ? 'page' : undefined}
            >
              {f.label}
            </Link>
          ))}
        </nav>
      </div>

      {/* Always in the page, so screen readers announce each change. */}
      <div role="status" className={announcement ? 'status-line status-line--success exchange-status-line' : undefined}>
        {announcement && (
          <>
            <Icon name="checkCircle" size={18} />
            <span>{announcement}</span>
          </>
        )}
      </div>

      {state.status === 'loading' && !data && (
        <p className="loading-inline" role="status">
          <Spinner /> Loading accounts…
        </p>
      )}
      {state.status === 'error' && (
        <ErrorState title="We couldn't load the accounts" error={state.error} onRetry={reload} />
      )}

      {data && state.status !== 'error' && (
        <div
          aria-busy={state.status === 'loading'}
          className={state.status === 'loading' ? 'is-refreshing' : undefined}
        >
          {data.items.length === 0 ? (
            <EmptyState
              icon="users"
              title={q || role || status ? 'No accounts match' : 'No accounts yet'}
              action={
                q || role || status ? (
                  <Link to="/admin/users" className="button button--secondary">
                    Clear search and filters
                  </Link>
                ) : undefined
              }
            >
              {q ? `Nothing found for “${q}”.` : undefined}
            </EmptyState>
          ) : (
            <>
              <p className="small muted results-count">
                {data.total} {data.total === 1 ? 'account' : 'accounts'}
              </p>
              <ul className="admin-list">
                {data.items.map((user) => (
                  <li key={user.id}>
                    <AccountCard
                      user={user}
                      isMe={user.id === profile.id}
                      roleLabel={roleLabel(user.role)}
                      superAdminLabel={superAdminLabel}
                      onAction={(kind) => setDialog({ kind, user })}
                    />
                  </li>
                ))}
              </ul>
              <Pagination
                page={data.page}
                totalPages={data.totalPages}
                hrefFor={(p) => hrefFor({ q, role, status, page: p })}
              />
            </>
          )}
        </div>
      )}

      <AccountDialog
        dialog={dialog}
        options={options}
        roleLabel={roleLabel}
        superAdminLabel={superAdminLabel}
        onClose={() => setDialog(null)}
        onDone={(updated, message, everyoneChanged) => {
          setDialog(null)
          setAnnouncement(message)
          if (everyoneChanged) {
            // The super admin moved: my own rights changed too, and other rows' buttons with them.
            reloadAccount()
            reload()
          } else if (data) {
            setData({ ...data, items: data.items.map((u) => (u.id === updated.id ? updated : u)) })
          }
        }}
      />
    </div>
  )
}

function nameOf(user: AdminUser): string {
  return user.displayName ?? displayEmail(user.email)
}

interface AccountCardProps {
  user: AdminUser
  isMe: boolean
  roleLabel: string
  superAdminLabel: string
  onAction: (kind: Kind) => void
}

function AccountCard({ user, isMe, roleLabel, superAdminLabel, onAction }: AccountCardProps) {
  const can = user.viewerCan
  const any = can.changeRole || can.suspend || can.reinstate || can.makeSuperAdmin
  return (
    <article className="card admin-row">
      <Avatar name={user.displayName} className="admin-row__lead" />
      <div className="admin-row__main">
        <h2 className="admin-row__title">
          {user.displayName ?? <span className="muted">No name yet</span>}
          {isMe && <span className="small muted"> (you)</span>}
        </h2>
        <p className="small admin-row__email">{displayEmail(user.email)}</p>
        <div className="admin-row__meta">
          {user.isSuperAdmin ? (
            <span className="badge badge--brand">{superAdminLabel}</span>
          ) : (
            <span className={`badge badge--${user.role === 'member' ? 'neutral' : 'info'}`}>{roleLabel}</span>
          )}
          {user.accountStatus === 'suspended' && <span className="badge badge--danger">Suspended</span>}
          <span className="small muted">
            {user.campus ?? 'No campus yet'} · Joined {formatDate(user.createdAt)}
          </span>
        </div>
      </div>
      <div className="admin-row__actions">
        {any ? (
          <>
            {can.changeRole && (
              <button type="button" className="button button--secondary button--sm" onClick={() => onAction('role')}>
                Change role
              </button>
            )}
            {can.reinstate && (
              <button
                type="button"
                className="button button--secondary button--sm"
                onClick={() => onAction('reinstate')}
              >
                Reinstate
              </button>
            )}
            {can.suspend && (
              <button
                type="button"
                className="button button--secondary button--sm moderation-actions__danger"
                onClick={() => onAction('suspend')}
              >
                Suspend
              </button>
            )}
            {can.makeSuperAdmin && (
              <button
                type="button"
                className="button button--secondary button--sm"
                onClick={() => onAction('superAdmin')}
              >
                Make {superAdminLabel.toLowerCase()}
              </button>
            )}
          </>
        ) : (
          <p className="small muted admin-row__why">
            {isMe && user.isSuperAdmin
              ? `This is you. To step back, use “Make ${superAdminLabel.toLowerCase()}” on another admin.`
              : isMe
                ? `This is you. Only the ${superAdminLabel.toLowerCase()} can change an admin's account.`
                : user.isSuperAdmin
                  ? `The ${superAdminLabel.toLowerCase()} can only hand the role over.`
                  : `Only the ${superAdminLabel.toLowerCase()} manages admins.`}
          </p>
        )}
      </div>
    </article>
  )
}

interface AccountDialogProps {
  dialog: { kind: Kind; user: AdminUser } | null
  options: ReportOptions
  roleLabel: (value: string) => string
  superAdminLabel: string
  onClose: () => void
  onDone: (updated: AdminUser, message: string, everyoneChanged: boolean) => void
}

function AccountDialog({ dialog, options, roleLabel, superAdminLabel, onClose, onDone }: AccountDialogProps) {
  const [newRole, setNewRole] = useState('')
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<{ role?: string; reason?: string; note?: string }>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [openFor, setOpenFor] = useState<string | null>(null)
  const mod = options.moderation
  const limits = mod?.limits ?? { noteMin: 10, noteMax: 500 }

  // A fresh, empty form each time a dialog opens (state reset during render, React's pattern).
  const key = dialog ? `${dialog.kind}:${dialog.user.id}` : null
  if (key !== openFor) {
    setOpenFor(key)
    setNewRole('')
    setReason('')
    setNote('')
    setErrors({})
    setError(null)
  }

  if (!dialog)
    return (
      <FormDialog open={false} title="" submitLabel="" busy={false} onSubmit={() => {}} onClose={onClose}>
        {null}
      </FormDialog>
    )

  const { kind, user } = dialog
  const name = nameOf(user)
  // Every rule a student can break (for a suspension), once each, in the API's order.
  const seen = new Set<string>()
  const ruleReasons = options.targetTypes
    .flatMap((type) => options.reasons[type])
    .filter((r) => !seen.has(r.code) && seen.add(r.code))
    .sort((a, b) => Number(a.code === 'other') - Number(b.code === 'other')) // "Other" last
  const roles = (mod?.roles ?? []).filter(
    (r) => r.value !== user.role && (r.value !== 'admin' || user.viewerCan.makeAdmin),
  )

  const text = {
    role: {
      title: `Change ${name}'s role?`,
      submit: 'Change role',
      body: `Takes effect on their next click. Moderators review reports; admins also manage accounts, categories and campus spots.`,
      legend: 'Why?',
      reasons: mod?.roleReasons ?? [],
    },
    suspend: {
      title: `Suspend ${name}?`,
      submit: 'Suspend account',
      body: `${name} can't use SwapSpace until an admin reinstates the account, and their posts disappear from Browse. Their pending requests are cancelled; accepted exchanges stay.`,
      legend: 'Which rule did they break?',
      reasons: ruleReasons,
    },
    reinstate: {
      title: `Reinstate ${name}?`,
      submit: 'Reinstate account',
      body: `${name} can use SwapSpace again. Requests cancelled by the suspension stay cancelled.`,
      legend: 'Why?',
      reasons: mod?.reinstateReasons ?? [],
    },
    superAdmin: {
      title: `Make ${name} the ${superAdminLabel.toLowerCase()}?`,
      submit: `Hand over the role`,
      body: `${name} becomes the ${superAdminLabel.toLowerCase()}. You stay an admin, but you can no longer manage other admins, and only ${name} can hand the role on.`,
      legend: 'Why?',
      reasons: mod?.transferReasons ?? [],
    },
  }[kind]

  async function submit() {
    const trimmed = note.trim()
    const next: typeof errors = {}
    if (kind === 'role' && !newRole) next.role = 'Choose the new role'
    if (!reason) next.reason = 'Choose a reason'
    if (!trimmed) next.note = 'Add an internal note: what you checked and why'
    setErrors(next)
    if (next.role || next.reason || next.note) return

    setBusy(true)
    setError(null)
    try {
      if (kind === 'superAdmin') {
        const updated = await transferSuperAdmin({ userId: user.id, reason, note: trimmed })
        onDone(updated, `${name} is now the ${superAdminLabel.toLowerCase()}.`, true)
      } else {
        const change =
          kind === 'role' ? { role: newRole } : { accountStatus: kind === 'suspend' ? 'suspended' : 'active' }
        const updated = await updateUser(user.id, { ...change, reason, note: trimmed })
        const message =
          kind === 'role'
            ? `${name} is now ${updated.role === 'admin' ? 'an' : 'a'} ${roleLabel(updated.role).toLowerCase()}.`
            : kind === 'suspend'
              ? `${name}'s account is suspended.`
              : `${name}'s account is active again.`
        onDone(updated, message, false)
      }
    } catch (err) {
      const fields = fieldErrorsOf(err, ['role', 'reason', 'note'] as const)
      if (fields) setErrors(fields)
      else setError(errorMessage(err)) // e.g. SUPER_ADMIN_ONLY, in the API's words
    } finally {
      setBusy(false)
    }
  }

  return (
    <FormDialog
      open
      title={text.title}
      description={<p>{text.body}</p>}
      submitLabel={text.submit}
      tone={kind === 'suspend' || kind === 'superAdmin' ? 'danger' : 'default'}
      busy={busy}
      error={error}
      onSubmit={() => void submit()}
      onClose={onClose}
    >
      {kind === 'role' && (
        <fieldset className="reason-picker" aria-describedby={errors.role ? 'new-role-error' : undefined}>
          <legend className="field__label">New role (now: {roleLabel(user.role)})</legend>
          {roles.map((r) => (
            <label key={r.value} className="reason-picker__option">
              <input
                type="radio"
                name="new-role"
                value={r.value}
                checked={newRole === r.value}
                onChange={() => {
                  setNewRole(r.value)
                  setErrors((e) => ({ ...e, role: undefined }))
                }}
              />
              {r.label}
            </label>
          ))}
          {errors.role && (
            <p className="field__error" id="new-role-error">
              <Icon name="alert" size={16} /> <span>{errors.role}</span>
            </p>
          )}
        </fieldset>
      )}
      <ReasonNoteFields
        legend={text.legend}
        reasons={text.reasons}
        reason={reason}
        onReason={(code) => {
          setReason(code)
          setErrors((e) => ({ ...e, reason: undefined }))
        }}
        note={note}
        onNote={(value) => {
          setNote(value)
          if (errors.note) setErrors((e) => ({ ...e, note: undefined }))
        }}
        noteHint={`Staff only, ${limits.noteMin}–${limits.noteMax} characters.`}
        noteMax={limits.noteMax}
        errors={errors}
      />
    </FormDialog>
  )
}
