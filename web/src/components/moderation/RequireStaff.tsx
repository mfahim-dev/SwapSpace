import type { ReactNode } from 'react'
import type { MyProfile } from '../../api/me'
import { RequireSignedIn } from '../../auth/RequireSignedIn'
import { NotFoundPage } from '../../pages/NotFoundPage'

// The staff area's door on the website. Members see the ordinary "Page not found", the same
// answer the API gives them (docs/moderation.md §1). Only for a good experience: every staff
// route checks the role again on the server.
export function RequireStaff({ children }: { children: (profile: MyProfile) => ReactNode }) {
  return (
    <RequireSignedIn>
      {(profile) => (profile.viewerCan?.moderate ? children(profile) : <NotFoundPage />)}
    </RequireSignedIn>
  )
}
