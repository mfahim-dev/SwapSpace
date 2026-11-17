import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { ApiError } from '../api/client'
import { getMe, type MyProfile } from '../api/me'
import { supabase } from '../lib/supabase'
import { AuthContext, type AccountState, type AuthContextValue, type SessionState } from './AuthContext'

// API answers that mean "you are signed in, but not allowed to use SwapSpace".
const BLOCKING_CODES = new Set(['EMAIL_DOMAIN_NOT_ALLOWED', 'ACCOUNT_SUSPENDED'])

function toSessionState(session: Session | null): SessionState {
  if (!session) return { status: 'signedOut' }
  return { status: 'signedIn', userId: session.user.id, email: session.user.email ?? '' }
}

// Keeps track of the Supabase session and loads the matching profile from OUR API.
// Supabase answers "who are you?"; only our API answers "are you allowed, and as what?".
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionState>(supabase ? { status: 'loading' } : { status: 'signedOut' })
  const [reloadKey, setReloadKey] = useState(0)
  // The last answer from our API, remembered together with WHICH request it answers.
  const [loaded, setLoaded] = useState<{ requestKey: string; state: AccountState } | null>(null)

  // 1. Follow the Supabase session (sign in, sign out, token refresh, other tabs).
  useEffect(() => {
    if (!supabase) return
    let active = true
    void supabase.auth.getSession().then(({ data }) => {
      if (active) setSession(toSessionState(data.session))
    })
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      // Only update when the PERSON changes; token refreshes keep the same user id.
      setSession((current) => {
        const updated = toSessionState(next)
        if (
          current.status === updated.status &&
          'userId' in current &&
          'userId' in updated &&
          current.userId === updated.userId
        ) {
          return current
        }
        return updated
      })
    })
    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [])

  const signOut = useCallback(async () => {
    // 'local' = only this browser. Supabase's default ('global') ends the login on EVERY
    // device and tab, so an old tab with an expired session (the automatic 401 clean-up
    // below) used to sign the student out of the tab where they had just logged in.
    await supabase?.auth.signOut({ scope: 'local' })
    setSession({ status: 'signedOut' })
  }, [])

  // 2. Whenever a different person signs in (or asks to retry), ask our API for their profile.
  const userId = session.status === 'signedIn' ? session.userId : null
  const requestKey = userId ? `${userId}:${reloadKey}` : null

  useEffect(() => {
    if (!requestKey) return
    let ignore = false
    const finish = (state: AccountState) => {
      if (!ignore) setLoaded({ requestKey, state })
    }
    getMe()
      .then((profile) => finish({ status: 'ready', profile }))
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 403 && BLOCKING_CODES.has(err.code)) {
          finish({ status: 'blocked', code: err.code, message: err.message })
        } else if (err instanceof ApiError && err.status === 401) {
          // Our API doesn't accept this session (e.g. it was revoked): start again.
          if (!ignore) void signOut()
        } else {
          const message = err instanceof ApiError ? err.message : 'Something went wrong while loading your account.'
          finish({ status: 'error', message })
        }
      })
    return () => {
      ignore = true
    }
  }, [requestKey, signOut])

  // Derived, not stored: nobody signed in -> idle; answer not here yet -> loading.
  const account = useMemo<AccountState>(() => {
    if (!requestKey) return { status: 'idle' }
    if (loaded?.requestKey === requestKey) return loaded.state
    return { status: 'loading' }
  }, [requestKey, loaded])

  const value = useMemo<AuthContextValue>(
    () => ({
      configured: supabase !== null,
      session,
      account,
      reloadAccount: () => setReloadKey((k) => k + 1),
      setProfile: (profile: MyProfile) => {
        if (requestKey) setLoaded({ requestKey, state: { status: 'ready', profile } })
      },
      signOut,
    }),
    [session, account, requestKey, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
