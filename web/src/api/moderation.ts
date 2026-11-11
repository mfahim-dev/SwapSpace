import { apiFetch } from './client'
import type { Listing, Page } from './listings'
import type { Need } from './needs'
import type { ReportTargetType } from './reports'

// The staff area (docs/openapi.yaml: ReportCaseRow, ReportCase, ResolveReport, RestorePost).
// Who may do what on a case comes from the API (`viewerCan`); the website only shows it.

export interface TargetSummary {
  type: ReportTargetType
  id: string
  title: string | null // null for a person
  status: string
  hiddenByModerator: boolean
  owner: { id: string; displayName: string | null; accountStatus: string }
}

export interface TargetDetail extends TargetSummary {
  description: string | null
  category: string | null
  listingType: string | null
  createdAt: string
}

export interface ReportCaseRow {
  reportId: string
  targetType: ReportTargetType
  target: TargetSummary
  reportCount: number
  reasons: { code: string; label: string; count: number }[]
  firstReportedAt: string
  lastReportedAt: string
}

export interface CaseReport {
  id: string
  reason: string
  reasonLabel: string
  details: string | null
  status: string
  statusLabel: string
  exchangeId: string | null
  createdAt: string
  closedAt: string | null
}

export interface StaffExchange {
  id: string
  status: string
  statusLabel: string
  mode: string
  note: string
  listing: { id: string; title: string }
  requester: { id: string; displayName: string | null }
  owner: { id: string; displayName: string | null }
  events: {
    id: string
    type: string
    actor: { id: string; displayName: string | null }
    reason: string | null
    reasonLabel: string | null
    createdAt: string
  }[]
  createdAt: string
}

export interface HistoryItem {
  id: string
  action: string
  actionLabel: string
  reason: string | null
  reasonLabel: string | null
  note: string | null
  actor: { id: string; displayName: string | null }
  createdAt: string
}

export interface ReportCase {
  reportId: string
  targetType: ReportTargetType
  target: TargetDetail
  status: 'open' | 'closed'
  openReportCount: number
  reports: CaseReport[]
  exchanges: StaffExchange[]
  history: HistoryItem[]
  viewerCan: { dismiss: boolean; hide: boolean; suspend: boolean; restore: boolean }
}

export type ResolveAction = 'dismiss_reports' | 'hide_target' | 'suspend_owner'

export interface ReportCasesQuery {
  status?: string // open | dismissed | resolved
  targetType?: string
  page?: number
}

export function listReportCases(query: ReportCasesQuery = {}): Promise<Page<ReportCaseRow>> {
  const params = new URLSearchParams()
  if (query.status) params.set('status', query.status)
  if (query.targetType) params.set('targetType', query.targetType)
  if (query.page && query.page > 1) params.set('page', String(query.page))
  const qs = params.toString()
  return apiFetch(`/api/v1/admin/reports${qs ? `?${qs}` : ''}`, { auth: true })
}

export function getReportCase(reportId: string): Promise<ReportCase> {
  return apiFetch(`/api/v1/admin/reports/${encodeURIComponent(reportId)}`, { auth: true })
}

export function resolveReportCase(
  reportId: string,
  input: { action: ResolveAction; reason: string; note: string },
): Promise<ReportCase> {
  return apiFetch(`/api/v1/admin/reports/${encodeURIComponent(reportId)}/resolve`, {
    method: 'POST',
    body: input,
    auth: true,
  })
}

export function restorePost(
  kind: 'listing' | 'need',
  id: string,
  input: { reason: string; note: string },
): Promise<Listing | Need> {
  return apiFetch(`/api/v1/admin/${kind === 'listing' ? 'listings' : 'needs'}/${encodeURIComponent(id)}/restore`, {
    method: 'POST',
    body: input,
    auth: true,
  })
}
