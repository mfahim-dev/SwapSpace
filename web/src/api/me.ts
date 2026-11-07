import { apiFetch } from './client'

// Same shape as MyProfile in docs/openapi.yaml. Role and status values come from the API;
// the website only displays them.
export interface MyProfile {
  id: string
  email: string
  displayName: string | null
  bio: string | null
  role: string
  accountStatus: string
  createdAt: string
  updatedAt: string
}

export function getMe(): Promise<MyProfile> {
  return apiFetch<MyProfile>('/api/v1/me', { auth: true })
}
