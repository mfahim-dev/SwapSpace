import { useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import { logIn } from '../auth/authActions'
import { useAuth } from '../auth/AuthContext'
import { safeNextPath } from '../auth/redirect'
import { Captcha, type CaptchaHandle } from '../components/auth/Captcha'
import { Alert, Spinner } from '../components/ui/Feedback'
import { CheckboxField, PasswordField, TextField } from '../components/ui/FormFields'
import { AuthLayout } from '../layout/AuthLayout'
import { rememberMe, setRememberMe } from '../lib/authStorage'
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
  // Starts as this browser's last choice, so a lab PC keeps it unticked.
  const [remember, setRemember] = useState(rememberMe)
  const captchaRef = useRef<CaptchaHandle>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)

  // Once Supabase reports the session, go where the user wanted to go.
  if (session.status === 'signedIn') return <Navigate to={next} replace />

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setFormError(null)

    const errors: FieldErrors = {}
    const trimmed = email.trim()
    if (!trimmed) errors.email = 'Enter your email address.'
    else if (!EMAIL_SHAPE.test(trimmed)) errors.email = 'Enter an email like name@cuiatd.edu.pk.'
    if (!password) errors.password = 'Enter your password.'
    setFieldErrors(errors)
    if (errors.email) return emailRef.current?.focus()
    if (errors.password) return passwordRef.current?.focus()

    setSubmitting(true)
    let captchaToken: string | undefined
    try {
      captchaToken = await captchaRef.current?.getToken()
    } catch (error) {
      setSubmitting(false)
      setFormError({ code: 'captcha', message: (error as Error).message })
      return
    }
    // Before signing in, so the new session is stored where the student chose.
    setRememberMe(remember)
    const result = await logIn(trimmed, password, captchaToken)
    captchaRef.current?.reset() // each token works once
    setSubmitting(false)
    if (!result.ok) setFormError({ code: result.code, message: result.message })
    // On success the session listener updates `session`, and the redirect above runs.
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
              {/* The code page can also send a new code if the first one is lost or expired. */}
              <Link to="/signup/verify" state={{ email: email.trim() }}>
                Enter your code
              </Link>
            </p>
          )}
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
        <CheckboxField
          label="Keep me signed in"
          hint="Untick this on a shared or lab computer. You'll be signed out when you close the tab."
          checked={remember}
          onChange={(e) => setRemember(e.target.checked)}
        />
        <Captcha ref={captchaRef} action="login" />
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
