import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { getAuthConfig } from '../api/authConfig'
import { signUp } from '../auth/authActions'
import { useAuth } from '../auth/AuthContext'
import { Captcha, type CaptchaHandle } from '../components/auth/Captcha'
import { Alert, Spinner } from '../components/ui/Feedback'
import { PasswordField, TextField } from '../components/ui/FormFields'
import { AuthLayout } from '../layout/AuthLayout'
import { useDocumentTitle } from '../lib/useDocumentTitle'

interface FieldErrors {
  email?: string
  password?: string
  confirmPassword?: string
}

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MIN_PASSWORD = 8

function domainOf(email: string): string {
  return email.slice(email.lastIndexOf('@') + 1).toLowerCase()
}

export function SignUpPage() {
  useDocumentTitle('Create your account')
  const { session } = useAuth()
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  // Allowed domains come from OUR API (the rule lives there). Until they load, or if the
  // API is unreachable, we skip the early warning: the API still enforces the rule.
  const [allowedDomains, setAllowedDomains] = useState<string[] | null>(null)

  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const confirmRef = useRef<HTMLInputElement>(null)
  const captchaRef = useRef<CaptchaHandle>(null)

  useEffect(() => {
    let ignore = false
    getAuthConfig()
      .then((config) => {
        if (!ignore) setAllowedDomains(config.allowedEmailDomains)
      })
      .catch(() => {})
    return () => {
      ignore = true
    }
  }, [])

  if (session.status === 'signedIn') return <Navigate to="/" replace />

  const domainHint = allowedDomains?.length
    ? `Use your university email, ending in ${allowedDomains.map((d) => `@${d}`).join(' or ')}.`
    : 'Use your university email.'

  function validate(): FieldErrors {
    const errors: FieldErrors = {}
    const trimmed = email.trim()
    if (!trimmed) errors.email = 'Enter your university email address.'
    else if (!EMAIL_SHAPE.test(trimmed)) errors.email = 'That doesn’t look like an email address.'
    else if (allowedDomains?.length && !allowedDomains.includes(domainOf(trimmed))) {
      // Error prevention: tell them now, not after they've confirmed an email that won't work.
      errors.email = `SwapSpace is only for campus members. ${domainHint}`
    }
    if (password.length < MIN_PASSWORD) errors.password = `Use at least ${MIN_PASSWORD} characters.`
    if (!confirmPassword) errors.confirmPassword = 'Type your password again.'
    else if (confirmPassword !== password) errors.confirmPassword = 'The passwords don’t match.'
    return errors
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setFormError(null)
    const errors = validate()
    setFieldErrors(errors)
    if (errors.email) return emailRef.current?.focus()
    if (errors.password) return passwordRef.current?.focus()
    if (errors.confirmPassword) return confirmRef.current?.focus()

    setSubmitting(true)
    let captchaToken: string | undefined
    try {
      captchaToken = await captchaRef.current?.getToken()
    } catch (error) {
      setSubmitting(false)
      setFormError((error as Error).message)
      return
    }
    const result = await signUp(email.trim(), password, captchaToken)
    captchaRef.current?.reset() // each token works once
    setSubmitting(false)
    if (!result.ok) {
      setFormError(result.message)
      return
    }
    navigate('/signup/verify', { state: { email: email.trim(), justSent: true } })
  }

  return (
    <AuthLayout>
      <div className="auth-card__header">
        <h1>Create your account</h1>
        <p>Join the students sharing books, notes and skills on campus.</p>
      </div>

      {formError && (
        <Alert tone="error" title="Couldn't create your account">
          <p>{formError}</p>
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
          hint={fieldErrors.email ? undefined : domainHint}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email}
        />
        <PasswordField
          ref={passwordRef}
          label="Password"
          name="new-password"
          autoComplete="new-password"
          hint={`At least ${MIN_PASSWORD} characters. Don't reuse a password from another site.`}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
        />
        <PasswordField
          ref={confirmRef}
          label="Confirm password"
          name="confirm-password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          error={fieldErrors.confirmPassword}
        />
        <Captcha ref={captchaRef} action="signup" />
        <button type="submit" className="button button--lg button--block" disabled={submitting}>
          {submitting ? (
            <>
              <Spinner /> Creating your account…
            </>
          ) : (
            'Create account'
          )}
        </button>
        <p className="small muted" style={{ margin: 0 }}>
          We'll email you a 6-digit code to confirm it's really you. Your email stays private: other students never see
          it.
        </p>
      </form>

      <p className="auth-card__footer">
        Already have an account? <Link to="/login">Log in</Link>
      </p>
    </AuthLayout>
  )
}
