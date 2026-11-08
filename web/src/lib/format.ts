// Presentation only: the API owns what roles and statuses MEAN; we just make them readable.
// Unknown values fall back to the raw value, so a new role from the API still shows up.
const ROLE_LABELS: Record<string, string> = { member: 'Member', moderator: 'Moderator', admin: 'Admin' }
const STATUS_LABELS: Record<string, string> = { active: 'Active', suspended: 'Suspended' }

export const roleLabel = (role: string) => ROLE_LABELS[role] ?? role
export const statusLabel = (status: string) => STATUS_LABELS[status] ?? status

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}

// Short dates for cards and rows (DESIGN.md §8): "8 Nov", or "8 Nov 2025" for another year.
export function formatShortDate(iso: string, now: Date = new Date()): string {
  const date = new Date(iso)
  const sameYear = date.getFullYear() === now.getFullYear()
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) })
}
