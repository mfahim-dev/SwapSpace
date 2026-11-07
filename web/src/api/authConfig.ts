import { apiFetch } from './client'

export interface AuthConfig {
  allowedEmailDomains: string[]
}

// Public: which email domains may sign up (so the form can warn before submitting).
export function getAuthConfig(): Promise<AuthConfig> {
  return apiFetch<AuthConfig>('/api/v1/auth/config')
}
