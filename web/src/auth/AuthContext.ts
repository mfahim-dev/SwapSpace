import { createContext, useContext } from 'react'
import type { MyProfile } from '../api/me'

// Is anyone signed in with Supabase? (Who are you?)
export type SessionState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; userId: string; email: string }

// What does OUR API say about that person? (Are you allowed in, and what's your profile?)
export type AccountState =
  | { status: 'idle' } // nobody signed in
  | { status: 'loading' }
  | { status: 'ready'; profile: MyProfile }
  | { status: 'blocked'; code: string; message: string } // 403: not campus, or suspended
  | { status: 'error'; message: string } // network/server problem, can retry

export interface AuthContextValue {
  configured: boolean // false until VITE_SUPABASE_* are set
  session: SessionState
  account: AccountState
  reloadAccount: () => void
  setProfile: (profile: MyProfile) => void // after a successful profile save
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>')
  return value
}
