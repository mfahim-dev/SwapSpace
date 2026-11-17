import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { resendConfirmation, verifySignupCode } from '../auth/authActions'
import { useAuth } from '../auth/AuthContext'
import { Captcha, type CaptchaHandle } from '../components/auth/Captcha'
import { Alert, Spinner } from '../components/ui/Feedback'
import { TextField } from '../components/ui/FormFields'
import { Icon } from '../components/ui/Icon'
import { AuthLayout } from '../layout/AuthLayout'
import { digitsOnly, SIGNUP_CODE_LENGTH } from '../lib/signupCode'
import { useDocumentTitle } from '../lib/useDocumentTitle'

const RESEND_COOLDOWN_SECONDS = 60
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

interface ArrivalState {
  email?: string
  justSent?: boolean // came straight from sign-up: an email is already on its way
}

interface FieldErrors {
  email?: string
  code?: string
}

// AUTH-02: enter the 6-digit code from the sign-up email. Reached from sign-up, and from
// log-in when the email isn't confirmed yet. After a page reload the email is gone from
// the history state, so the page asks for it again.
export function VerifyEmailPage() {
  useDocumentTitle('Enter your code')
  const { session } = useAuth()
  const arrival = (useLocation().state as ArrivalState | null) ?? {}
  const knownEmail = arrival.email ?? null

  const [email, setEmail] = useState(knownEmail ?? '')
  const [code, setCode] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [cooldown, setCooldown] = useState(arrival.justSent ? RESEND_COOLDOWN_SECONDS : 0)
  const [resendMessage, setResendMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  const emailRef = useRef<HTMLInputElement>(null)
  const codeRef = useRef<HTMLInputElement>(null)
  const captchaRef = useRef<CaptchaHandle>(null)

  // Count down so people don't hammer "send again" (Supabase also limits emails).
  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  // A correct code signs the student in; the next step is setting up the profile.
  if (session.status === 'signedIn') return <Navigate to="/profile" replace />

  const trimmedEmail = email.trim()

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setFormError(null)
    const errors: FieldErrors = {}
    if (!knownEmail) {
      if (!trimmedEmail) errors.email = 'Enter the email you signed up with.'
      else if (!EMAIL_SHAPE.test(trimmedEmail)) errors.email = 'Enter an email like name@cuiatd.edu.pk.'
    }
    if (code.length !== SIGNUP_CODE_LENGTH) errors.code = `Enter all ${SIGNUP_CODE_LENGTH} digits from the email.`
    setFieldErrors(errors)
    if (errors.email) return emailRef.current?.focus()
    if (errors.code) return codeRef.current?.focus()

    setSubmitting(true)
    const result = await verifySignupCode(trimmedEmail, code)
    setSubmitting(false)
    if (!result.ok) {
      setFormError(result.message)
      codeRef.current?.select()
    }
    // On success the session listener updates `session`, and the redirect above runs.
  }

  async function handleResend() {
    setResendMessage(null)
    if (!EMAIL_SHAPE.test(trimmedEmail)) {
      setFieldErrors({ email: 'Enter the email you signed up with first.' })
      emailRef.current?.focus()
      return
    }
    setCooldown(RESEND_COOLDOWN_SECONDS)
    let captchaToken: string | undefined
    try {
      captchaToken = await captchaRef.current?.getToken()
    } catch (error) {
      setCooldown(0)
      setResendMessage({ tone: 'error', text: (error as Error).message })
      return
    }
    const result = await resendConfirmation(trimmedEmail, captchaToken)
    captchaRef.current?.reset() // each token works once
    setResendMessage(
      result.ok
        ? { tone: 'success', text: 'We sent a new code. It can take a minute to arrive. Older codes stop working.' }
        : { tone: 'error', text: result.message },
    )
  }

  return (
    <AuthLayout>
      <span className="icon-circle icon-circle--info">
        <Icon name="mail" size={28} />
      </span>
      <div className="auth-card__header">
        <h1>Enter your code</h1>
        {knownEmail ? (
          <p>
            We sent a {SIGNUP_CODE_LENGTH}-digit code to <strong>{knownEmail}</strong>. Enter it here to activate your
            account.
          </p>
        ) : (
          <p>Enter the {SIGNUP_CODE_LENGTH}-digit code from your sign-up email to activate your account.</p>
        )}
      </div>

      {formError && (
        <Alert tone="error" title="That didn't work">
          <p>{formError}</p>
        </Alert>
      )}

      <form className="form" onSubmit={(e) => void handleSubmit(e)} noValidate>
        {!knownEmail && (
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
        )}
        <TextField
          ref={codeRef}
          label={`${SIGNUP_CODE_LENGTH}-digit code`}
          name="code"
          className="input input--code"
          // one-time-code lets phones offer the code from the email or SMS keyboard bar.
          autoComplete="one-time-code"
          inputMode="numeric"
          pattern="[0-9]*"
          spellCheck={false}
          autoFocus={Boolean(knownEmail)}
          value={code}
          onChange={(e) => setCode(digitsOnly(e.target.value))}
          error={fieldErrors.code}
        />
        <button type="submit" className="button button--lg button--block" disabled={submitting}>
          {submitting ? (
            <>
              <Spinner /> Checking…
            </>
          ) : (
            'Confirm email'
          )}
        </button>
      </form>

      {/* Help and "send a new code" sit below the form, with the same gap as the form's fields. */}
      <div className="auth-card__extra">
        {resendMessage && (
          <Alert tone={resendMessage.tone}>
            <p>{resendMessage.text}</p>
          </Alert>
        )}

        <div className="card" style={{ background: 'var(--color-surface-muted)', boxShadow: 'none' }}>
          <h2 className="small" style={{ fontSize: 'var(--text-sm)', marginBottom: 'var(--space-2)' }}>
            Didn't get it?
          </h2>
          <ul className="small muted" style={{ margin: 0, paddingLeft: 'var(--space-5)' }}>
            <li>Check your spam or junk folder.</li>
            <li>Make sure you typed your university email correctly.</li>
            <li>
              If you already have an account, no new email is sent. <Link to="/login">Log in</Link> instead.
            </li>
          </ul>
          <p className="small" style={{ margin: 'var(--space-4) 0 0' }}>
            <button type="button" className="link-button" onClick={() => void handleResend()} disabled={cooldown > 0}>
              {cooldown > 0 ? `Send a new code in ${cooldown}s` : 'Send a new code'}
            </button>
          </p>
          {/* The bot check for "Send a new code" (checking the code itself needs none). */}
          <Captcha ref={captchaRef} action="resend" />
        </div>
      </div>

      <p className="auth-card__footer">
        Wrong email? <Link to="/signup">Sign up again</Link>
      </p>
    </AuthLayout>
  )
}
