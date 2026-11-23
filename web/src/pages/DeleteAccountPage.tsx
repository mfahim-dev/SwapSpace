import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import {
  getDeletionStatus,
  scheduleDeletion,
  sendDeletionCode,
  verifyDeletionCode,
  type DeletionStatus,
} from '../api/accountDeletion'
import { getAuthConfig } from '../api/authConfig'
import { ApiError } from '../api/client'
import { loadExchangeOptions, statusLabel } from '../api/exchanges'
import { logIn } from '../auth/authActions'
import { useAuth } from '../auth/AuthContext'
import { RequireSignedIn } from '../auth/RequireSignedIn'
import { Captcha, type CaptchaHandle } from '../components/auth/Captcha'
import { Alert, Spinner } from '../components/ui/Feedback'
import { PasswordField, TextField } from '../components/ui/FormFields'
import { Icon } from '../components/ui/Icon'
import { ErrorState } from '../components/ui/StateMessage'
import { displayEmail } from '../lib/displayEmail'
import { authFailureMessage, captchaAttempt } from '../lib/turnstile'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { useLoader } from '../lib/useLoader'

// "Delete your account" (docs/account-deletion.md §5), reached from Profile → Account.
// Blockers first (staff role, open exchanges), then two checks: a code emailed to the
// university address, then the password (signing in again, so the API sees a fresh proof).
// When it's scheduled, the account reloads and the "will be deleted on …" screen takes over.
export function DeleteAccountPage() {
  useDocumentTitle('Delete your account')
  return <RequireSignedIn>{(profile) => <DeleteAccount email={profile.email} />}</RequireSignedIn>
}

const RESEND_SECONDS = 60

function DeleteAccount({ email }: { email: string }) {
  const { state, reload } = useLoader('account-deletion', getDeletionStatus)

  return (
    <div className="container page page--narrow delete-account">
      <Link to="/profile" className="back-link">
        <Icon name="arrowLeft" size={16} /> Back to your profile
      </Link>
      <div className="page-header">
        <h1>Delete your account</h1>
        <p className="muted">Take your profile and personal details off SwapSpace.</p>
      </div>

      {state.status === 'error' ? (
        <ErrorState title="We couldn't load this page" error={state.error} onRetry={reload} />
      ) : state.status !== 'ready' ? (
        <p className="muted">
          <Spinner /> Loading…
        </p>
      ) : (
        <DeleteSteps email={email} status={state.data} reload={reload} />
      )}
    </div>
  )
}

function DeleteSteps({ email, status, reload }: { email: string; status: DeletionStatus; reload: () => void }) {
  const days = status.limits.gracePeriodDays
  return (
    <>
      <section className="card" aria-labelledby="happens-heading">
        <h2 id="happens-heading" className="detail-section-title">
          <Icon name="info" size={20} /> What happens
        </h2>
        <ul className="help-list">
          <li>
            You get <strong>{days} days</strong> to change your mind: log in and press <strong>Keep my account</strong>.
          </li>
          <li>During those days your posts are hidden, and requests still waiting for an answer are cancelled.</li>
          <li>
            After that your profile, photo, contact details and posts are deleted for good. Exchanges you were part of
            stay in the other student's history as “Deleted student”.
          </li>
          <li>You can sign up again later with the same email, as a new account.</li>
        </ul>
      </section>

      <Blockers status={status} />

      {status.canStart && <Checks email={email} status={status} reload={reload} />}
    </>
  )
}

function Blockers({ status }: { status: DeletionStatus }) {
  const config = useLoader('auth-config', getAuthConfig)
  const options = useLoader('exchange-options', loadExchangeOptions)
  const supportEmail = config.state.status === 'ready' ? config.state.data.supportEmail : null
  const { staff, openExchanges } = status.blockers

  if (!status.available) {
    return (
      <Alert tone="warning" title="You can't delete your account here yet">
        <p>
          It isn't set up on the server right now.{' '}
          {supportEmail ? (
            <>
              Email <a href={`mailto:${supportEmail}`}>{supportEmail}</a> from your university email instead.
            </>
          ) : (
            'Ask a SwapSpace admin instead.'
          )}
        </p>
      </Alert>
    )
  }
  if (staff) {
    return (
      <Alert tone="info" title="Staff accounts can't be deleted here">
        <p>Ask an admin to make you a member first. The super admin hands the role over first.</p>
      </Alert>
    )
  }
  if (openExchanges.length === 0) return null
  return (
    <section className="card" aria-labelledby="open-heading">
      <h2 id="open-heading" className="detail-section-title">
        <Icon name="alert" size={20} /> Finish or cancel these first
      </h2>
      <p className="muted">
        Someone is counting on {openExchanges.length === 1 ? 'this exchange' : 'these exchanges'}, so your account can't
        be deleted while {openExchanges.length === 1 ? "it's" : "they're"} open.
      </p>
      <ul className="delete-account__open">
        {openExchanges.map((x) => (
          <li key={x.id}>
            <Link to={`/exchanges/${x.id}`}>{x.title}</Link>
            <span className="muted small">
              {options.state.status === 'ready' ? statusLabel(options.state.data, x.status) : x.status}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

// Step 1: the emailed code. Step 2: the password, then the final button.
function Checks({ email, status, reload }: { email: string; status: DeletionStatus; reload: () => void }) {
  const [step, setStep] = useState<'start' | 'code' | 'password'>(
    status.code?.verified ? 'password' : status.code ? 'code' : 'start',
  )
  return step === 'password' ? (
    <PasswordStep
      email={email}
      days={status.limits.gracePeriodDays}
      onCodeLost={() => setStep('code')}
      reload={reload}
    />
  ) : (
    <CodeStep
      email={email}
      length={status.limits.codeLength}
      minutes={status.limits.codeMinutes}
      alreadySent={step === 'code'}
      lastSentAt={status.code?.sentAt ?? null}
      onVerified={() => setStep('password')}
    />
  )
}

function CodeStep({
  email,
  length,
  minutes,
  alreadySent,
  lastSentAt,
  onVerified,
}: {
  email: string
  length: number
  minutes: number
  alreadySent: boolean
  lastSentAt: string | null
  onVerified: () => void
}) {
  const [sent, setSent] = useState(alreadySent)
  const [sentAt, setSentAt] = useState<number | null>(lastSentAt ? new Date(lastSentAt).getTime() : null)
  const [now, setNow] = useState(() => Date.now())
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState<'send' | 'verify' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<string | undefined>()
  const codeRef = useRef<HTMLInputElement>(null)

  // The "Send a new code" countdown (the API allows one a minute).
  useEffect(() => {
    if (!sentAt) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [sentAt])
  const wait = sentAt ? Math.max(0, RESEND_SECONDS - Math.floor((now - sentAt) / 1000)) : 0

  async function send() {
    setBusy('send')
    setError(null)
    try {
      await sendDeletionCode()
      setSent(true)
      setSentAt(Date.now())
      setNow(Date.now())
      setCode('')
      setFieldError(undefined)
      setTimeout(() => codeRef.current?.focus(), 0)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.')
    } finally {
      setBusy(null)
    }
  }

  async function verify(event: FormEvent) {
    event.preventDefault()
    const digits = code.replace(/\D/g, '')
    if (digits.length !== length) {
      setFieldError(`Enter the ${length}-digit code from the email.`)
      return codeRef.current?.focus()
    }
    setBusy('verify')
    setError(null)
    setFieldError(undefined)
    try {
      await verifyDeletionCode(digits)
      onVerified()
    } catch (err) {
      if (err instanceof ApiError && err.code === 'WRONG_CODE') {
        const left = (err.details as { attemptsLeft?: number } | undefined)?.attemptsLeft
        setFieldError(`${err.message}${left !== undefined ? ` ${left} ${left === 1 ? 'try' : 'tries'} left.` : ''}`)
        codeRef.current?.focus()
      } else {
        setError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.')
      }
      setBusy(null)
    }
  }

  return (
    <section className="card delete-account__step" aria-labelledby="code-heading">
      <h2 id="code-heading" className="detail-section-title">
        <Icon name="mail" size={20} /> Step 1 of 2: Confirm it's you
      </h2>
      {error && (
        <Alert tone="error" title="That didn't work">
          <p>{error}</p>
        </Alert>
      )}
      {!sent ? (
        <>
          <p>
            We'll email a {length}-digit code to <strong>{displayEmail(email)}</strong>. It works for {minutes} minutes.
          </p>
          <div className="form-actions">
            <button type="button" className="button" onClick={() => void send()} disabled={busy !== null}>
              {busy === 'send' ? (
                <>
                  <Spinner /> Sending…
                </>
              ) : (
                <>
                  <Icon name="mail" size={18} /> Email me a code
                </>
              )}
            </button>
          </div>
        </>
      ) : (
        <form className="form delete-account__form" onSubmit={(e) => void verify(e)} noValidate>
          <p>
            We sent a code to <strong>{displayEmail(email)}</strong>. Check your inbox (and the spam folder).
          </p>
          <TextField
            ref={codeRef}
            label={`${length}-digit code`}
            name="code"
            className="input input--code"
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]*"
            spellCheck={false}
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, '').slice(0, length + 2))}
            error={fieldError}
          />
          <div className="form-actions">
            <button type="submit" className="button" disabled={busy !== null}>
              {busy === 'verify' ? (
                <>
                  <Spinner /> Checking…
                </>
              ) : (
                'Confirm code'
              )}
            </button>
            <button
              type="button"
              className="button button--ghost"
              onClick={() => void send()}
              disabled={busy !== null || wait > 0}
            >
              {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}

function PasswordStep({
  email,
  days,
  onCodeLost,
  reload,
}: {
  email: string
  days: number
  onCodeLost: () => void
  reload: () => void
}) {
  const { reloadAccount } = useAuth()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<string | undefined>()
  const passwordRef = useRef<HTMLInputElement>(null)
  const captchaRef = useRef<CaptchaHandle>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (!password) {
      setFieldError('Enter your password.')
      return passwordRef.current?.focus()
    }
    setFieldError(undefined)
    setBusy(true)

    // Sign in again: the new session proves the password to the API (the password itself
    // only goes to the sign-in service, never to SwapSpace's server).
    const captcha = await captchaAttempt(captchaRef.current)
    const result = await logIn(email, password, captcha.token)
    captchaRef.current?.reset()
    if (!result.ok) {
      setBusy(false)
      setFieldError(authFailureMessage(result, captcha))
      return passwordRef.current?.focus()
    }

    try {
      await scheduleDeletion()
      reloadAccount() // the account now says "will be deleted on …"; that screen takes over
    } catch (err) {
      setBusy(false)
      if (err instanceof ApiError && err.code === 'CODE_NOT_VERIFIED') return onCodeLost()
      if (err instanceof ApiError && (err.code === 'OPEN_EXCHANGES' || err.code === 'DELETION_SCHEDULED')) {
        return reload()
      }
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.')
    }
  }

  return (
    <section className="card delete-account__step" aria-labelledby="password-heading">
      <h2 id="password-heading" className="detail-section-title">
        <Icon name="lock" size={20} /> Step 2 of 2: Enter your password
      </h2>
      <p>Code confirmed. Enter your password to delete your account. You'll have {days} days to change your mind.</p>
      {error && (
        <Alert tone="error" title="Your account wasn't deleted">
          <p>{error}</p>
        </Alert>
      )}
      <form className="form delete-account__form" onSubmit={(e) => void submit(e)} noValidate>
        <PasswordField
          ref={passwordRef}
          label="Password"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldError}
        />
        <Captcha ref={captchaRef} action="login" />
        <div className="form-actions">
          <button type="submit" className="button button--danger" disabled={busy}>
            {busy ? (
              <>
                <Spinner /> Deleting…
              </>
            ) : (
              <>
                <Icon name="logout" size={18} /> Delete my account
              </>
            )}
          </button>
          <Link to="/profile" className="button button--secondary">
            Cancel
          </Link>
        </div>
      </form>
    </section>
  )
}
