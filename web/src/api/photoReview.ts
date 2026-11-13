import { apiFetch } from './client'

// Staff photo review (docs/openapi.yaml /admin/photos). Who may decide comes from viewerCan.
export interface AdminPhoto {
  id: string
  status: 'pending' | 'approved' | 'rejected' | 'removed'
  statusLabel: string
  url: string | null
  person: { id: string; displayName: string | null; email: string }
  visibility: string
  submittedAt: string
  decidedAt: string | null
  reasonLabel: string | null
  viewerCan: { approve: boolean; reject: boolean; remove: boolean }
  blockedBecause: string | null
}

export interface PhotoPage {
  items: AdminPhoto[]
  page: number
  limit: number
  total: number
  totalPages: number
}

export function listPhotos(query: {
  status: 'pending' | 'approved'
  userId?: string
  page?: number
}): Promise<PhotoPage> {
  const params = new URLSearchParams({ status: query.status })
  if (query.userId) params.set('userId', query.userId)
  if (query.page && query.page > 1) params.set('page', String(query.page))
  return apiFetch(`/api/v1/admin/photos?${params}`, { auth: true })
}

export type PhotoDecision = 'approve' | 'reject' | 'remove'

export function decidePhoto(
  id: string,
  decision: PhotoDecision,
  body: { reason?: string; note?: string } = {},
): Promise<AdminPhoto> {
  return apiFetch(`/api/v1/admin/photos/${encodeURIComponent(id)}/${decision}`, { method: 'POST', body, auth: true })
}
