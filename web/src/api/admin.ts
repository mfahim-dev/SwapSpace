import { apiFetch } from './client'
import type { Page } from './listings'

// Admin-only routes (docs/openapi.yaml: AdminUser, AdminCategory, AdminSpot, AuditItem).
// Who may do what to an account comes from the API (`viewerCan` on each row).

export interface AdminUser {
  id: string
  email: string
  displayName: string | null
  role: string
  isSuperAdmin: boolean
  accountStatus: string
  campus: string | null
  createdAt: string
  viewerCan: { changeRole: boolean; makeAdmin: boolean; suspend: boolean; reinstate: boolean; makeSuperAdmin: boolean }
}

export interface AdminCategory {
  id: string
  slug: string
  name: string
  description: string | null
  isActive: boolean
  sortOrder: number
  listingCount: number
  needCount: number
}

export interface AdminSpot {
  id: string
  name: string
  description: string | null
  isActive: boolean
  sortOrder: number
  meetingCount: number
}

export interface AdminProgramme {
  id: string
  code: string
  name: string
  description: null // programmes have no description (keeps the shared admin list simple)
  isActive: boolean
  sortOrder: number
  profileCount: number
}

export interface AuditItem {
  id: string
  action: string
  actionLabel: string
  reason: string | null
  reasonLabel: string | null
  note: string | null
  details: unknown
  actor: { id: string; displayName: string | null }
  target: { type: string; id: string; label: string | null }
  createdAt: string
}

export interface UsersQuery {
  q?: string
  role?: string
  status?: string
  page?: number
}

function qs(params: Record<string, string | number | undefined>): string {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '' && !(key === 'page' && value === 1)) query.set(key, String(value))
  }
  const text = query.toString()
  return text ? `?${text}` : ''
}

export function listUsers(query: UsersQuery = {}): Promise<Page<AdminUser>> {
  return apiFetch(`/api/v1/admin/users${qs({ ...query })}`, { auth: true })
}

export function updateUser(
  id: string,
  input: { role?: string; accountStatus?: string; reason: string; note: string },
): Promise<AdminUser> {
  return apiFetch(`/api/v1/admin/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: input, auth: true })
}

export function transferSuperAdmin(input: { userId: string; reason: string; note: string }): Promise<AdminUser> {
  return apiFetch('/api/v1/admin/super-admin/transfer', { method: 'POST', body: input, auth: true })
}

export function listCategories(): Promise<{ items: AdminCategory[] }> {
  return apiFetch('/api/v1/admin/categories', { auth: true })
}

export function createCategory(input: {
  slug: string
  name: string
  description?: string
  sortOrder?: number
  note?: string
}): Promise<AdminCategory> {
  return apiFetch('/api/v1/admin/categories', { method: 'POST', body: input, auth: true })
}

export function updateCategory(
  id: string,
  input: { name?: string; description?: string | null; sortOrder?: number; isActive?: boolean; note?: string },
): Promise<AdminCategory> {
  return apiFetch(`/api/v1/admin/categories/${encodeURIComponent(id)}`, { method: 'PATCH', body: input, auth: true })
}

export function listSpots(): Promise<{ items: AdminSpot[] }> {
  return apiFetch('/api/v1/admin/campus-spots', { auth: true })
}

export function createSpot(input: {
  name: string
  description?: string
  sortOrder?: number
  note?: string
}): Promise<AdminSpot> {
  return apiFetch('/api/v1/admin/campus-spots', { method: 'POST', body: input, auth: true })
}

export function updateSpot(
  id: string,
  input: { name?: string; description?: string | null; sortOrder?: number; isActive?: boolean; note?: string },
): Promise<AdminSpot> {
  return apiFetch(`/api/v1/admin/campus-spots/${encodeURIComponent(id)}`, { method: 'PATCH', body: input, auth: true })
}

export function listAudit(query: { action?: string; page?: number } = {}): Promise<Page<AuditItem>> {
  return apiFetch(`/api/v1/admin/audit${qs({ ...query })}`, { auth: true })
}

// Programmes: admin-managed, never seeded (the code is what registration numbers contain).
export async function listProgrammes(): Promise<{ items: AdminProgramme[] }> {
  const data = await apiFetch<{ items: Omit<AdminProgramme, 'description'>[] }>('/api/v1/admin/programmes', {
    auth: true,
  })
  return { items: data.items.map((p) => ({ ...p, description: null })) }
}

export async function createProgramme(input: {
  code: string
  name: string
  sortOrder?: number
  note?: string
}): Promise<AdminProgramme> {
  const p = await apiFetch<Omit<AdminProgramme, 'description'>>('/api/v1/admin/programmes', {
    method: 'POST',
    body: input,
    auth: true,
  })
  return { ...p, description: null }
}

export async function updateProgramme(
  id: string,
  input: { name?: string; sortOrder?: number; isActive?: boolean; note?: string },
): Promise<AdminProgramme> {
  const p = await apiFetch<Omit<AdminProgramme, 'description'>>(`/api/v1/admin/programmes/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: input,
    auth: true,
  })
  return { ...p, description: null }
}
