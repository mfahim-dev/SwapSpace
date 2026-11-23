import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import type { MyProfile } from '../api/me'
import { Icon } from '../components/ui/Icon'
import { LoadingScreen } from '../components/ui/Feedback'
import { AccountBlockedScreen } from './AccountBlockedScreen'
import { AccountLeavingScreen } from './AccountLeavingScreen'
import { useAuth } from './AuthContext'
import { loginPathFor } from './redirect'

interface RequireSignedInProps {
  children: (profile: MyProfile) => ReactNode
}

// Wraps pages that need a signed-in, allowed account. Covers every state:
// loading, signed out (-> login, then back here), blocked (403), error (retry), waiting to
// be deleted (Keep my account), ready.
// This is only for a good experience: the API checks the token on every request anyway.
export function RequireSignedIn({ children }: RequireSignedInProps) {
  const { session, account, reloadAccount } = useAuth()
  const location = useLocation()

  if (session.status === 'loading') return <LoadingScreen message="Checking your session…" />
  if (session.status === 'signedOut') {
    return <Navigate to={loginPathFor(location.pathname + location.search)} replace />
  }

  switch (account.status) {
    case 'ready':
      // Waiting to be deleted: only "Keep my account" works (the API refuses the rest).
      if (account.profile?.deletion) return <AccountLeavingScreen dueAt={account.profile.deletion.dueAt} />
      return <>{children(account.profile)}</>
    case 'blocked':
      return <AccountBlockedScreen code={account.code} message={account.message} />
    case 'error':
      return (
        <div className="state-screen">
          <div className="state-screen__inner" role="alert">
            <span className="icon-circle icon-circle--danger">
              <Icon name="alert" size={28} />
            </span>
            <h1>We couldn't load your account</h1>
            <p>{account.message}</p>
            <div className="state-screen__actions">
              <button type="button" className="button" onClick={reloadAccount}>
                <Icon name="refresh" size={18} />
                Try again
              </button>
            </div>
          </div>
        </div>
      )
    default:
      return <LoadingScreen message="Loading your account…" />
  }
}
