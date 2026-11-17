import { act, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { getMe } from '../api/me'
import { SARA } from '../test/renderWithAuth'
import { useAuth } from './AuthContext'
import { AuthProvider } from './AuthProvider'

// A fake Supabase client: we control the session and fire auth events ourselves.
const { fakeSupabase, emit } = vi.hoisted(() => {
  let listener: ((event: string, session: unknown) => void) | null = null
  const fakeSupabase = {
    auth: {
      getSession: vi.fn(),
      onAuthStateChange: vi.fn((cb: (event: string, session: unknown) => void) => {
        listener = cb
        return { data: { subscription: { unsubscribe: vi.fn() } } }
      }),
      signOut: vi.fn().mockResolvedValue({ error: null }),
    },
  }
  return { fakeSupabase, emit: (event: string, session: unknown) => listener?.(event, session) }
})
vi.mock('../lib/supabase', () => ({ supabase: fakeSupabase }))
vi.mock('../api/me', () => ({ getMe: vi.fn() }))
const getMeMock = vi.mocked(getMe)

const saraSession = { user: { id: SARA.id, email: SARA.email }, access_token: 't' }

function Probe() {
  const { session, account } = useAuth()
  return (
    <p>
      session:{session.status} account:{account.status}
      {account.status === 'blocked' && ` code:${account.code}`}
      {account.status === 'ready' && ` email:${account.profile.email}`}
    </p>
  )
}

function renderProvider() {
  return render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  )
}

beforeEach(() => {
  getMeMock.mockReset()
  fakeSupabase.auth.getSession.mockReset()
  fakeSupabase.auth.signOut.mockClear()
})

describe('AuthProvider', () => {
  it('is signed out when there is no stored session', async () => {
    fakeSupabase.auth.getSession.mockResolvedValue({ data: { session: null } })
    renderProvider()

    expect(await screen.findByText('session:signedOut account:idle')).toBeInTheDocument()
    expect(getMeMock).not.toHaveBeenCalled()
  })

  it('restores a session and loads the profile from our API', async () => {
    fakeSupabase.auth.getSession.mockResolvedValue({ data: { session: saraSession } })
    getMeMock.mockResolvedValue(SARA)
    renderProvider()

    expect(await screen.findByText(`session:signedIn account:ready email:${SARA.email}`)).toBeInTheDocument()
  })

  it('marks the account blocked when the API says ACCOUNT_SUSPENDED', async () => {
    fakeSupabase.auth.getSession.mockResolvedValue({ data: { session: saraSession } })
    getMeMock.mockRejectedValue(new ApiError(403, 'ACCOUNT_SUSPENDED', 'Your account is suspended.'))
    renderProvider()

    expect(await screen.findByText('session:signedIn account:blocked code:ACCOUNT_SUSPENDED')).toBeInTheDocument()
  })

  it('signs out when our API rejects the session (401)', async () => {
    fakeSupabase.auth.getSession.mockResolvedValue({ data: { session: saraSession } })
    getMeMock.mockRejectedValue(new ApiError(401, 'INVALID_TOKEN', 'Invalid access token'))
    renderProvider()

    expect(await screen.findByText('session:signedOut account:idle')).toBeInTheDocument()
    // Only this browser: never end the student's logins in other tabs or on other devices.
    expect(fakeSupabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
  })

  it('shows an error state (not a blank page) when the server is unreachable', async () => {
    fakeSupabase.auth.getSession.mockResolvedValue({ data: { session: saraSession } })
    getMeMock.mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', "Can't reach the SwapSpace server."))
    renderProvider()

    expect(await screen.findByText('session:signedIn account:error')).toBeInTheDocument()
  })

  it('does not reload the profile on a token refresh (same person)', async () => {
    fakeSupabase.auth.getSession.mockResolvedValue({ data: { session: saraSession } })
    getMeMock.mockResolvedValue(SARA)
    renderProvider()
    await screen.findByText(/account:ready/)

    act(() => emit('TOKEN_REFRESHED', { ...saraSession, access_token: 't2' }))

    expect(getMeMock).toHaveBeenCalledTimes(1)
  })

  it('reacts to signing out in another tab', async () => {
    fakeSupabase.auth.getSession.mockResolvedValue({ data: { session: saraSession } })
    getMeMock.mockResolvedValue(SARA)
    renderProvider()
    await screen.findByText(/account:ready/)

    act(() => emit('SIGNED_OUT', null))

    expect(await screen.findByText('session:signedOut account:idle')).toBeInTheDocument()
  })
})
