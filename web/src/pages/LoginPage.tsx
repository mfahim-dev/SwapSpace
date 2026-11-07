import { useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import { logIn, resendConfirmation } from '../auth/authActions'
import { useAuth } from '../auth/AuthContext'
import { safeNextPath } from '../auth/redirect'
import { Alert, Spinner } from '../components/ui/Feedback'
import { PasswordField, TextField } from '../components/ui/FormFields'
import { AuthLayout } from '../layout/AuthLayout'
import { useDocumentTitle } from '../lib/useDocumentTitle'

interface FieldErrors {
  email?: string
  password?: string
}

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function LoginPage() {
  useDocumentTitle('Log in')
  const { session } = useAuth()
  const [params] = useSearchParams()
  const next = safeNextPath(params.get('next'))

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<{ code: string; message: string } | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent' | string>('idle')
  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)

  // Once Supabase reports the session, go where the user wanted to go.
  if (session.status === 'signedIn') return <Navigate to={next} replace />

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setFormError(null)
    setResendState('idle')

    const errors: FieldErrors = {}
    const trimmed = email.trim()
    if (!trimmed) errors.email = 'Enter your email address.'
    else if (!EMAIL_SHAPE.test(trimmed)) errors.email = 'Enter an email like name@cuiatd.edu.pk.'
    if (!password) errors.password = 'Enter your password.'
    setFieldErrors(errors)
    if (errors.email) return emailRef.current?.focus()
    if (errors.password) return passwordRef.current?.focus()

    setSubmitting(true)
    const result = await logIn(trimmed, password)
    setSubmitting(false)
    if (!result.ok) setFormError({ code: result.code, message: result.message })
    // On success the session listener updates `session`, and the redirect above runs.
  }

  async function handleResend() {
    setResendState('sending')
    const result = await resendConfirmation(email.trim())
    setResendState(result.ok ? 'sent' : result.message)
  }

  return (
    <AuthLayout>
      <div className="auth-card__header">
        <h1>Welcome back</h1>
        <p>Log in to continue swapping on campus.</p>
      </div>

      {formError && (
        <Alert tone="error" title="Couldn't log you in">
          <p>{formError.message}</p>
          {formError.code === 'email_not_confirmed' && (
            <p>
              {resendState === 'sent' ? (
                'A new confirmation link is on its way. Check your inbox (and spam folder).'
              ) : (
                <button
                  type="button"
                  className="link-button"
                  onClick={() => void handleResend()}
                  disabled={resendState === 'sending'}
                >
                  {resendState === 'sending' ? 'Sending…' : 'Send the confirmation link again'}
                </button>
              )}
            </p>
          )}
          {resendState !== 'idle' && resendState !== 'sending' && resendState !== 'sent' && <p>{resendState}</p>}
        </Alert>
      )}

      <form className="form" onSubmit={(e) => void handleSubmit(e)} noValidate>
        <TextField
          ref={emailRef}
          label="University email"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          placeholder="name@cuiatd.edu.pk"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email}
        />
        <PasswordField
          ref={passwordRef}
          label="Password"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
        />
        <button type="submit" className="button button--lg button--block" disabled={submitting}>
          {submitting ? (
            <>
              <Spinner /> Logging in…
            </>
          ) : (
            'Log in'
          )}
        </button>
      </form>

      <p className="auth-card__footer">
        New to SwapSpace? <Link to="/signup">Create an account</Link>
      </p>
    </AuthLayout>
  )
}
