import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { resendConfirmation } from '../auth/authActions'
import { Alert } from '../components/ui/Feedback'
import { Icon } from '../components/ui/Icon'
import { AuthLayout } from '../layout/AuthLayout'
import { useDocumentTitle } from '../lib/useDocumentTitle'

const RESEND_COOLDOWN_SECONDS = 60

export function CheckEmailPage() {
  useDocumentTitle('Check your email')
  const location = useLocation()
  const email = (location.state as { email?: string } | null)?.email ?? null

  const [cooldown, setCooldown] = useState(0)
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  // Count down so people don't hammer "resend" (Supabase also rate-limits emails).
  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  async function handleResend() {
    if (!email) return
    setMessage(null)
    setCooldown(RESEND_COOLDOWN_SECONDS)
    const result = await resendConfirmation(email)
    setMessage(
      result.ok
        ? { tone: 'success', text: 'We sent a new link. It can take a minute to arrive.' }
        : { tone: 'error', text: result.message },
    )
  }

  return (
    <AuthLayout>
      <span className="icon-circle icon-circle--info">
        <Icon name="mail" size={28} />
      </span>
      <div className="auth-card__header">
        <h1>Check your email</h1>
        {email ? (
          <p>
            We sent a confirmation link to <strong>{email}</strong>. Open it to activate your
            account.
          </p>
        ) : (
          <p>We sent you a confirmation link. Open it to activate your account.</p>
        )}
      </div>

      {message && (
        <Alert tone={message.tone}>
          <p>{message.text}</p>
        </Alert>
      )}

      <div className="card" style={{ background: 'var(--color-surface-muted)', boxShadow: 'none' }}>
        <h2 className="small" style={{ fontSize: 'var(--text-sm)', marginBottom: 'var(--space-2)' }}>
          Didn't get it?
        </h2>
        <ul className="small muted" style={{ margin: 0, paddingLeft: 'var(--space-5)' }}>
          <li>Check your spam or junk folder.</li>
          <li>Make sure you typed your university email correctly.</li>
          <li>If you already have an account, no new email is sent. <Link to="/login">Log in</Link> instead.</li>
        </ul>
        {email && (
          <p className="small" style={{ margin: 'var(--space-4) 0 0' }}>
            <button type="button" className="link-button" onClick={() => void handleResend()} disabled={cooldown > 0}>
              {cooldown > 0 ? `Send again in ${cooldown}s` : 'Send the link again'}
            </button>
          </p>
        )}
      </div>

      <p className="auth-card__footer">
        Wrong email? <Link to="/signup">Sign up again</Link>
      </p>
    </AuthLayout>
  )
}
