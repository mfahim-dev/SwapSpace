import { AuthError } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

// Sign up / log in / resend talk to Supabase directly (it owns passwords; our API never
// sees them). Every outcome becomes a short result the pages can show.

export type AuthResult = { ok: true } | { ok: false; code: string; message: string }

const NOT_CONFIGURED: AuthResult = {
  ok: false,
  code: 'not_configured',
  message: 'Sign-in is not set up on this website yet.',
}

// Friendly wording for the Supabase error codes students are likely to hit.
const MESSAGES: Record<string, string> = {
  invalid_credentials: 'That email and password don’t match. Check them and try again.',
  email_not_confirmed: 'Please confirm your email first. Enter the 6-digit code we emailed you when you signed up.',
  // Supabase uses this one code for a wrong code AND an expired one.
  otp_expired: 'That code is wrong or has expired. Check the digits, or send a new code.',
  weak_password: 'That password is too weak. Use at least 8 characters with a mix of letters and numbers.',
  over_email_send_rate_limit: 'Too many emails were sent just now. Please wait a few minutes and try again.',
  over_request_rate_limit: 'Too many attempts. Please wait a minute and try again.',
  email_address_invalid: 'That email address isn’t valid.',
  email_address_not_authorized: 'We couldn’t send an email to that address yet. Please contact the SwapSpace team.',
  signup_disabled: 'New sign-ups are paused at the moment.',
  captcha_failed: 'The security check didn’t go through. Refresh the page and try again.',
}

function toResult(error: AuthError): AuthResult {
  const code = error.code ?? (error.status === 0 ? 'network' : 'unknown')
  if (code === 'network' || error.name === 'AuthRetryableFetchError') {
    return {
      ok: false,
      code: 'network',
      message: 'Can’t reach the sign-in service. Check your connection and try again.',
    }
  }
  return { ok: false, code, message: MESSAGES[code] ?? error.message ?? 'Something went wrong. Please try again.' }
}

// Only kept so an old confirmation link (sent before the switch) still lands somewhere.
export function confirmationRedirectUrl(): string {
  return `${window.location.origin}/auth/confirmed`
}

// captchaToken: the one-time Turnstile token (undefined while the bot check is off).
export async function signUp(email: string, password: string, captchaToken?: string): Promise<AuthResult> {
  if (!supabase) return NOT_CONFIGURED
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: confirmationRedirectUrl(), captchaToken },
  })
  // Note: if the email is already registered, Supabase still answers "ok" without sending
  // anything, so nobody can find out which emails have accounts. We show the same screen.
  return error ? toResult(error) : { ok: true }
}

export async function logIn(email: string, password: string, captchaToken?: string): Promise<AuthResult> {
  if (!supabase) return NOT_CONFIGURED
  const { error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken } })
  return error ? toResult(error) : { ok: true }
}

// Checks the code from the email. On success Supabase signs the student in, and the
// session listener in AuthProvider picks that up.
export async function verifySignupCode(email: string, code: string): Promise<AuthResult> {
  if (!supabase) return NOT_CONFIGURED
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'signup' })
  return error ? toResult(error) : { ok: true }
}

// Sends the sign-up email again (with a new code).
export async function resendConfirmation(email: string, captchaToken?: string): Promise<AuthResult> {
  if (!supabase) return NOT_CONFIGURED
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: confirmationRedirectUrl(), captchaToken },
  })
  return error ? toResult(error) : { ok: true }
}
