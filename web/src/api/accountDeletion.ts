import { apiFetch } from './client'

// Self-service account deletion (docs/account-deletion.md). Every rule (who may, what
// blocks it, the limits) comes from the API; the website only shows the steps.

export interface OpenExchange {
  id: string
  title: string
  status: string
}

export interface DeletionStatus {
  status: 'none' | 'scheduled'
  deletionDueAt: string | null
  canStart: boolean
  available: boolean
  blockers: { staff: boolean; openExchanges: OpenExchange[] }
  code: { sentAt: string; expiresAt: string; verified: boolean; verifiedUntil: string | null } | null
  limits: { gracePeriodDays: number; codeLength: number; codeMinutes: number; passwordMinutes: number }
}

export function getDeletionStatus(): Promise<DeletionStatus> {
  return apiFetch<DeletionStatus>('/api/v1/me/deletion', { auth: true })
}

export function sendDeletionCode(): Promise<{ sentTo: string; expiresAt: string }> {
  return apiFetch('/api/v1/me/deletion/code', { method: 'POST', auth: true })
}

export function verifyDeletionCode(code: string): Promise<{ verifiedUntil: string }> {
  return apiFetch('/api/v1/me/deletion/code/verify', { method: 'POST', auth: true, body: { code } })
}

// Call right after signing in again with the password: the new token carries that proof.
export function scheduleDeletion(): Promise<{ deletionDueAt: string }> {
  return apiFetch('/api/v1/me/deletion', { method: 'POST', auth: true })
}

export function cancelDeletion(): Promise<{ status: 'none' }> {
  return apiFetch('/api/v1/me/deletion/cancel', { method: 'POST', auth: true })
}

// "Monday, 30 November 2026"
export function formatDeletionDay(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}
