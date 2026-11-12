import { apiFetch } from './client'

export interface AuthConfig {
  allowedEmailDomains: string[]
  // Where a suspended student writes to ask for a review (null until the admin sets it).
  supportEmail?: string | null
}

// Public: which email domains may sign up (so the form can warn before submitting).
export function getAuthConfig(): Promise<AuthConfig> {
  return apiFetch<AuthConfig>('/api/v1/auth/config')
}
