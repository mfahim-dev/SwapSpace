import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../config'
import { authStorage } from './authStorage'

// Why sign-in can't start, shown in the setup notice (null = all good).
export type SupabaseConfigProblem = 'missing' | 'invalid_url' | null

function looksLikeSupabaseUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' || parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'
  } catch {
    return false // e.g. the placeholder "https://<project-ref>.supabase.co"
  }
}

function setUp(): { client: SupabaseClient | null; problem: SupabaseConfigProblem } {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return { client: null, problem: 'missing' }
  if (!looksLikeSupabaseUrl(SUPABASE_URL)) return { client: null, problem: 'invalid_url' }
  try {
    const client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      // authStorage = localStorage, or sessionStorage when "Keep me signed in" is unticked.
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storage: authStorage },
    })
    return { client, problem: null }
  } catch {
    // A bad setting must never blank the whole site: show the setup notice instead.
    return { client: null, problem: 'invalid_url' }
  }
}

const result = setUp()

// One shared Supabase client. It stores the session in the browser, refreshes the
// access token before it expires, and reads the token from the email-confirmation link.
// Null when the VITE_SUPABASE_* values are missing or wrong (the site shows a notice).
export const supabase: SupabaseClient | null = result.client
export const supabaseConfigProblem: SupabaseConfigProblem = result.problem
