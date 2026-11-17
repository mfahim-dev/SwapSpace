import { describe, expect, it } from 'vitest'
import { authFailureMessage, CaptchaError, captchaAttempt } from './turnstile'

describe('captchaAttempt', () => {
  it('passes the token on', async () => {
    await expect(captchaAttempt({ getToken: async () => 'tok' })).resolves.toEqual({ token: 'tok' })
  })

  it('never blocks the attempt when the check fails: no token, plus the reason', async () => {
    const attempt = await captchaAttempt({
      getToken: async () => {
        throw new CaptchaError('600010')
      },
    })
    expect(attempt.token).toBeUndefined()
    expect(attempt.problem).toContain('Cloudflare error 600010')
  })

  it('works when the check is off (no widget)', async () => {
    await expect(captchaAttempt(null)).resolves.toEqual({ token: undefined })
  })
})

describe('authFailureMessage', () => {
  const problem = { problem: 'The security check didn’t finish.' }

  it('explains the bot check only when Supabase refused because of it', () => {
    expect(authFailureMessage({ code: 'captcha_failed', message: 'x' }, problem)).toBe(problem.problem)
    expect(authFailureMessage({ code: 'invalid_credentials', message: 'Wrong password' }, problem)).toBe(
      'Wrong password',
    )
    expect(authFailureMessage({ code: 'captcha_failed', message: 'Refresh and try again' }, {})).toBe(
      'Refresh and try again',
    )
  })
})
