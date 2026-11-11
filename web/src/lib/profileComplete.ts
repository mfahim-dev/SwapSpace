import type { MyProfile } from '../api/me'

// What a profile still needs before posting or requesting (the API enforces the same rule:
// 409 PROFILE_INCOMPLETE with details.missing). Display name + campus, required since 2026-11-11.
export function missingForProfile(profile: MyProfile): string | null {
  const name = !profile.displayName
  const campus = !profile.campus
  if (name && campus) return 'a display name and your campus'
  if (name) return 'a display name'
  if (campus) return 'your campus'
  return null
}
