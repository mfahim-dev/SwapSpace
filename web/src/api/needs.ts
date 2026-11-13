import type { HiddenNotice } from './appeals'
import { apiFetch } from './client'
import { browseQuery, type BrowseFilters, type Page } from './listings'

// Shapes from docs/openapi.yaml (Need, CreateNeed). Same vocabulary as listings, so labels
// come from GET /listing-options too.
export interface Need {
  id: string
  title: string
  description: string
  category: { id: string; slug: string; name: string }
  desiredTypes: string[] // kinds of offer that would help
  acceptableModes: string[]
  availability: string[]
  status: string // open | closed
  closedAt: string | null
  owner: { id: string; displayName: string | null; photoUrl?: string | null } // photo only if they let you see it
  viewerCan: { edit: boolean; close: boolean; report: boolean; appeal?: boolean }
  // Only on GET /:id, for the owner and staff: why a moderator hid it (null if not hidden).
  moderation?: HiddenNotice | null
  createdAt: string
  updatedAt: string
}

export interface CreateNeedInput {
  categoryId: string
  title: string
  description: string
  desiredTypes: string[]
  acceptableModes: string[]
  availability?: string[]
}

export type UpdateNeedInput = Partial<CreateNeedInput>

// Same filters (and query parameter names) as browsing listings.
export function getNeeds(filters: BrowseFilters): Promise<Page<Need>> {
  const qs = browseQuery(filters)
  return apiFetch(`/api/v1/needs${qs ? `?${qs}` : ''}`, { auth: true })
}

export function createNeed(input: CreateNeedInput): Promise<Need> {
  return apiFetch('/api/v1/needs', { method: 'POST', body: input, auth: true })
}

export function getNeed(id: string): Promise<Need> {
  return apiFetch(`/api/v1/needs/${encodeURIComponent(id)}`, { auth: true })
}

export function updateNeed(id: string, input: UpdateNeedInput): Promise<Need> {
  return apiFetch(`/api/v1/needs/${encodeURIComponent(id)}`, { method: 'PATCH', body: input, auth: true })
}

export function closeNeed(id: string): Promise<Need> {
  return apiFetch(`/api/v1/needs/${encodeURIComponent(id)}/close`, { method: 'POST', auth: true })
}

export function getMyNeeds(params: { status?: string; page?: number } = {}): Promise<Page<Need>> {
  const query = new URLSearchParams()
  if (params.status) query.set('status', params.status)
  if (params.page && params.page > 1) query.set('page', String(params.page))
  const qs = query.toString()
  return apiFetch(`/api/v1/me/needs${qs ? `?${qs}` : ''}`, { auth: true })
}
