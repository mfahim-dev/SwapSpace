import { createClient } from '@supabase/supabase-js'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { authStorage, setRememberMe } from './authStorage'

// A real Supabase client using our storage adapter, against a fake auth server.
function b64(o: object) {
  return btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
}
const now = Math.floor(Date.now() / 1000)
const user = { id: '11111111-1111-1111-1111-111111111111', email: 'sara@cuiatd.edu.pk', aud: 'authenticated' }
const accessToken = `${b64({ alg: 'ES256', typ: 'JWT' })}.${b64({ sub: user.id, exp: now + 3600, iat: now, aud: 'authenticated', email: user.email })}.sig`

function fakeFetch() {
  return vi.fn(async (url: string) => {
    if (String(url).includes('/token?grant_type=password')) {
      return new Response(
        JSON.stringify({
          access_token: accessToken,
          refresh_token: 'r1',
          token_type: 'bearer',
          expires_in: 3600,
          expires_at: now + 3600,
          user,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      )
    }
    return new Response('{}', { status: 404 })
  })
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

describe.each([true, false])('log-in with Keep me signed in = %s', (remember) => {
  it('keeps the session after signing in', async () => {
    const fetch = fakeFetch()
    const client = createClient('https://abcd1234.supabase.co', 'sb_publishable_test', {
      auth: { persistSession: true, autoRefreshToken: false, detectSessionInUrl: false, storage: authStorage },
      global: { fetch: fetch as unknown as typeof globalThis.fetch },
    })
    const events: string[] = []
    client.auth.onAuthStateChange((event, session) => events.push(`${event}:${session ? 'session' : 'none'}`))
    await client.auth.getSession()

    setRememberMe(remember)
    const { error } = await client.auth.signInWithPassword({
      email: user.email,
      password: 'x',
      options: { captchaToken: 'tok' },
    })
    expect(error).toBeNull()

    const { data } = await client.auth.getSession()
    // Stored in the place the student chose, and only there.
    const [kept, other] = remember ? [localStorage, sessionStorage] : [sessionStorage, localStorage]
    expect(Object.keys(kept).some((k) => k.endsWith('-auth-token'))).toBe(true)
    expect(Object.keys(other).some((k) => k.endsWith('-auth-token'))).toBe(false)
    expect(data.session?.access_token).toBe(accessToken)
    expect(events.at(-1)).toBe('SIGNED_IN:session')
  })
})
