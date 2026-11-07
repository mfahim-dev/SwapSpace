import { afterEach, describe, expect, it, vi } from 'vitest'

// Loads lib/supabase with the given settings (it reads them once, at import time).
async function loadWith(url: string | undefined, key: string | undefined) {
  vi.resetModules()
  vi.doMock('../config', () => ({ SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: key }))
  return import('./supabase')
}

afterEach(() => {
  vi.doUnmock('../config')
})

describe('Supabase client setup', () => {
  it('reports missing settings instead of crashing', async () => {
    const mod = await loadWith(undefined, undefined)
    expect(mod.supabase).toBeNull()
    expect(mod.supabaseConfigProblem).toBe('missing')
  })

  it('reports the placeholder URL as invalid instead of blanking the site', async () => {
    const mod = await loadWith('https://<project-ref>.supabase.co', 'sb_publishable_test')
    expect(mod.supabase).toBeNull()
    expect(mod.supabaseConfigProblem).toBe('invalid_url')
  })

  it('creates the client for a real-looking URL', async () => {
    const mod = await loadWith('https://abcd1234.supabase.co', 'sb_publishable_test')
    expect(mod.supabase).not.toBeNull()
    expect(mod.supabaseConfigProblem).toBeNull()
  })
})
