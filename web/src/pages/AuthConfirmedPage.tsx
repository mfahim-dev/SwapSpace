import { useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { LoadingScreen } from '../components/ui/Feedback'
import { Icon } from '../components/ui/Icon'
import { AuthLayout } from '../layout/AuthLayout'
import { useDocumentTitle } from '../lib/useDocumentTitle'

// Supabase reports a bad link (expired, already used) in the URL, e.g.
// /auth/confirmed#error=access_denied&error_code=otp_expired&error_description=...
function readLinkError(): string | null {
  const hash = new URLSearchParams(window.location.hash.slice(1))
  const query = new URLSearchParams(window.location.search)
  const code = hash.get('error_code') ?? query.get('error_code') ?? hash.get('error') ?? query.get('error')
  if (!code) return null
  if (code === 'otp_expired') return 'This confirmation link has expired or was already used.'
  return hash.get('error_description') ?? query.get('error_description') ?? 'This confirmation link didn’t work.'
}

// Where an OLD email-confirmation link lands (sign-up now uses a 6-digit code, see
// VerifyEmailPage; links sent before the switch can still arrive). Supabase signs the user in from the link
// automatically (if it was opened in the same browser).
export function AuthConfirmedPage() {
  useDocumentTitle('Email confirmed')
  const { session } = useAuth()
  const [linkError] = useState(readLinkError)

  if (linkError) {
    return (
      <AuthLayout>
        <span className="icon-circle icon-circle--warning">
          <Icon name="alert" size={28} />
        </span>
        <div className="auth-card__header">
          <h1>That link didn't work</h1>
          <p>{linkError}</p>
        </div>
        <p className="muted">
          If you already confirmed your email, just log in. Otherwise, log in and we'll help you confirm it with a code
          instead.
        </p>
        <Link to="/login" className="button button--lg button--block">
          Go to log in
        </Link>
      </AuthLayout>
    )
  }

  if (session.status === 'loading') return <LoadingScreen message="Confirming your email…" />

  return (
    <AuthLayout>
      <span className="icon-circle icon-circle--success">
        <Icon name="checkCircle" size={28} />
      </span>
      <div className="auth-card__header">
        <h1>Email confirmed</h1>
        <p>
          {session.status === 'signedIn'
            ? 'Your account is active and you’re signed in. Welcome to SwapSpace!'
            : 'Your account is active. Log in to get started.'}
        </p>
      </div>
      {session.status === 'signedIn' ? (
        <Link to="/profile" className="button button--lg button--block">
          Set up your profile
          <Icon name="arrowRight" size={18} />
        </Link>
      ) : (
        <Link to="/login" className="button button--lg button--block">
          Log in
        </Link>
      )}
    </AuthLayout>
  )
}
