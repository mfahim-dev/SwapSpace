import { apiFetch } from './client'

// Shapes from docs/openapi.yaml (CreateReport, ReportOptions). Which reasons fit which
// target, and which reason needs details, come from the API: never hard-coded here.

export type ReportTargetType = 'listing' | 'need' | 'user'

export interface ReportReason {
  code: string
  label: string
  detailsRequired: boolean
}

export interface ReportOptions {
  targetTypes: ReportTargetType[]
  reasons: Record<ReportTargetType, ReportReason[]>
  statuses: { value: string; label: string }[]
  limits: { detailsMin: number; detailsMax: number; perUserPer24h: number }
  // For the staff screens (optional: older test fixtures don't have it).
  moderation?: {
    actionLabels: Record<string, string>
    dismissReasons: { code: string; label: string }[]
    restoreReasons: { code: string; label: string }[]
    // Admin account screens (M6e).
    reinstateReasons?: { code: string; label: string }[]
    roleReasons?: { code: string; label: string }[]
    roles?: { value: string; label: string }[]
    superAdminLabel?: string
    transferReasons?: { code: string; label: string }[]
    // Appeals of hidden posts (M6g): a reason list per outcome.
    appeals?: {
      limits: { messageMin: number; messageMax: number; windowDays: number }
      statuses: { value: string; label: string }[]
      overturnReasons: { code: string; label: string }[]
      upholdReasons: { code: string; label: string }[]
    }
    limits: { noteMin: number; noteMax: number }
  }
}

export interface CreateReportInput {
  targetType: ReportTargetType
  targetId: string
  reason: string
  details?: string
  exchangeId?: string // only when reporting the other person from an exchange page
}

export function getReportOptions(): Promise<ReportOptions> {
  return apiFetch('/api/v1/report-options')
}

// 201 { id }. The reporter never gets anything else back (no status page in v1).
export function createReport(input: CreateReportInput): Promise<{ id: string }> {
  return apiFetch('/api/v1/reports', { method: 'POST', body: input, auth: true })
}

// Cached once per visit (constants on the server). A failed load can be retried.
let optionsPromise: Promise<ReportOptions> | null = null
export function loadReportOptions(): Promise<ReportOptions> {
  optionsPromise ??= getReportOptions().catch((err: unknown) => {
    optionsPromise = null
    throw err
  })
  return optionsPromise
}

// For tests: start every test with an empty cache.
export function resetReportOptionsCache() {
  optionsPromise = null
}
