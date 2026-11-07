import { apiFetch } from './client'

// Same shape as HealthReport in api/src/services/health.service.ts
export interface HealthReport {
  status: 'ok' | 'degraded'
  database: 'connected' | 'unreachable' | 'not_configured'
  uptimeSeconds: number
  timestamp: string
}

// 503 still carries a useful report ("API up, database down"), so accept it as data.
export function getHealth(): Promise<HealthReport> {
  return apiFetch<HealthReport>('/health', { acceptStatuses: [503] })
}
