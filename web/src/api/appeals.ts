import { apiFetch } from './client'
import type { Page } from './listings'

// Appeals of hidden posts (docs/openapi.yaml: HiddenNotice, AppealNotice, AppealRow).
// Who may appeal or decide comes from the API (viewerCan); the website only shows it.

export type AppealStatus = 'pending' | 'upheld' | 'overturned'

// On the owner's own listing / need page (and staff's view of it).
export interface AppealNotice {
  status: AppealStatus
  statusLabel: string
  message: string
  createdAt: string
  decidedAt: string | null
  decidedReasonLabel: string | null // never the staff note
}

export interface HiddenNotice {
  actionId?: string // what POST /appeals refers to (older fixtures don't have it)
  hiddenReasonLabel: string | null
  hiddenAt: string
  appealableUntil?: string
  appeal?: AppealNotice | null
}

interface Person {
  id: string
  displayName: string | null
}

// One appeal as staff see it (with the hide's internal note).
export interface AppealRow {
  id: string
  status: AppealStatus
  statusLabel: string
  message: string
  createdAt: string
  decidedAt: string | null
  decidedReasonLabel: string | null
  decidedBy: Person | null
  target: { type: 'listing' | 'need'; id: string; title: string }
  owner: Person
  hide: { actionId: string; reasonLabel: string | null; note: string | null; hiddenAt: string; by: Person }
  reportId: string | null
  appealableUntil: string
  viewerCan: { decide: boolean }
  decideBlockedReason: 'own_post' | 'own_decision' | null
}

export type AppealOutcome = 'upheld' | 'overturned'

// 201 { id }. The appellant is the signed-in user.
export function createAppeal(input: { actionId: string; message: string }): Promise<{ id: string }> {
  return apiFetch('/api/v1/appeals', { method: 'POST', body: input, auth: true })
}

export function listAppeals(params: { status: 'pending' | 'decided'; page: number }): Promise<Page<AppealRow>> {
  const qs = new URLSearchParams({ status: params.status, page: String(params.page) })
  return apiFetch(`/api/v1/admin/appeals?${qs}`, { auth: true })
}

export function decideAppeal(
  id: string,
  input: { outcome: AppealOutcome; reason: string; note: string },
): Promise<AppealRow> {
  return apiFetch(`/api/v1/admin/appeals/${encodeURIComponent(id)}/decide`, { method: 'POST', body: input, auth: true })
}
