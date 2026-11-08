import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { vi } from 'vitest'
import type { MyProfile } from '../api/me'
import { AuthContext, type AccountState, type AuthContextValue, type SessionState } from '../auth/AuthContext'

// Fictional test user.
export const SARA: MyProfile = {
  id: '0b6f3a52-6a4e-4c8e-9d1e-2f6c1b9a7e11',
  email: 'sara.test@cuiatd.edu.pk',
  displayName: null,
  bio: null,
  role: 'member',
  accountStatus: 'active',
  createdAt: '2026-11-07T10:00:00.000Z',
  updatedAt: '2026-11-07T10:00:00.000Z',
}

export const SIGNED_IN: SessionState = { status: 'signedIn', userId: SARA.id, email: SARA.email }

// Shows the current URL so tests can check redirects.
// oxlint-disable-next-line react/only-export-components -- test helper, never hot-reloaded
function LocationProbe() {
  const location = useLocation()
  return <div data-testid="location">{location.pathname + location.search}</div>
}

interface Options {
  route?: string | { pathname: string; search?: string; state?: unknown } // the URL (and history state) to start on
  path?: string // the route pattern the element is mounted at
  session?: SessionState
  account?: AccountState
  auth?: Partial<AuthContextValue>
}

// Renders a page as a given kind of user, without Supabase or the network.
export function renderWithAuth(ui: ReactElement, options: Options = {}) {
  const auth: AuthContextValue = {
    configured: true,
    session: options.session ?? { status: 'signedOut' },
    account: options.account ?? { status: 'idle' },
    reloadAccount: vi.fn(),
    setProfile: vi.fn(),
    signOut: vi.fn().mockResolvedValue(undefined),
    ...options.auth,
  }
  const path = options.path ?? '/'
  const result = render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[options.route ?? path]}>
        <Routes>
          <Route path={path} element={ui} />
          <Route path="*" element={null} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  return { ...result, auth }
}
