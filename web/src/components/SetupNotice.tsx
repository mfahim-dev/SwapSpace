import { supabaseConfigProblem } from '../lib/supabase'
import { Alert } from './ui/Feedback'

// Shown at the top of every page while sign-in can't start, so a fresh clone (or a typo)
// explains itself instead of failing silently.
export function SetupNotice() {
  const invalid = supabaseConfigProblem === 'invalid_url'
  return (
    <div className="container" style={{ paddingTop: 'var(--space-4)' }}>
      <Alert tone="warning" title={invalid ? 'Sign-in settings look wrong' : "Sign-in isn't configured yet"}>
        <p>
          {invalid ? (
            <>
              <code>VITE_SUPABASE_URL</code> in <code>web/.env.local</code> isn't a valid address. It should look like{' '}
              <code>https://abcd1234.supabase.co</code> (the same value as <code>SUPABASE_URL</code> in{' '}
              <code>api/.env</code>).
            </>
          ) : (
            <>
              Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> to{' '}
              <code>web/.env.local</code> (see <code>web/.env.example</code>).
            </>
          )}{' '}
          Then restart <code>npm run dev</code>.
        </p>
      </Alert>
    </div>
  )
}
