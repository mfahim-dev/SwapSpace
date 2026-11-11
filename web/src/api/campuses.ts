import { apiFetch } from './client'

export interface Campus {
  id: string
  slug: string
  name: string
  description: string | null
}

// Public: the campuses a student can pick on their profile.
export function getCampuses(): Promise<{ items: Campus[] }> {
  return apiFetch('/api/v1/campuses')
}
