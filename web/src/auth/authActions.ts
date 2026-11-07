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
  email_not_confirmed: 'Please confirm your email first. We sent you a link when you signed up.',
  weak_password: 'That password is too weak. Use at least 8 characters with a mix of letters and numbers.',
  over_email_send_rate_limit: 'Too many emails were sent just now. Please wait a few minutes and try again.',
  over_request_rate_limit: 'Too many attempts. Please wait a minute and try again.',
  email_address_invalid: 'That email address isn’t valid.',
  email_address_not_authorized: 'We couldn’t send an email to that address yet. Please contact the SwapSpace team.',
  signup_disabled: 'New sign-ups are paused at the moment.',
}

function toResult(error: AuthError): AuthResult {
  const code = error.code ?? (error.status === 0 ? 'network' : 'unknown')
  if (code === 'network' || error.name === 'AuthRetryableFetchError') {
    return { ok: false, code: 'network', message: 'Can’t reach the sign-in service. Check your connection and try again.' }
  }
  return { ok: false, code, message: MESSAGES[code] ?? error.message ?? 'Something went wrong. Please try again.' }
}

// Where the email-confirmation link sends people back to.
export function confirmationRedirectUrl(): string {
  return `${window.location.origin}/auth/confirmed`
}

export async function signUp(email: string, password: string): Promise<AuthResult> {
  if (!supabase) return NOT_CONFIGURED
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: confirmationRedirectUrl() },
  })
  // Note: if the email is already registered, Supabase still answers "ok" without sending
  // anything, so nobody can find out which emails have accounts. We show the same screen.
  return error ? toResult(error) : { ok: true }
}

export async function logIn(email: string, password: string): Promise<AuthResult> {
  if (!supabase) return NOT_CONFIGURED
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  return error ? toResult(error) : { ok: true }
}

export async function resendConfirmation(email: string): Promise<AuthResult> {
  if (!supabase) return NOT_CONFIGURED
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: confirmationRedirectUrl() },
  })
  return error ? toResult(error) : { ok: true }
}
