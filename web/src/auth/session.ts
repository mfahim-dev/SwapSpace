import { supabase } from '../lib/supabase'

// The current access token (JWT) to send to our API, or null when signed out.
export async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null
  const { data } = await supabase.auth.getSession()
  return data.session?.access_token ?? null
}

// Asks Supabase for a fresh token (used once if the API says TOKEN_EXPIRED).
export async function refreshAccessToken(): Promise<string | null> {
  if (!supabase) return null
  const { data, error } = await supabase.auth.refreshSession()
  if (error) return null
  return data.session?.access_token ?? null
}
