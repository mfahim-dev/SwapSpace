import { Alert } from './ui/Feedback'

// Shown at the top of every page while VITE_SUPABASE_* are missing, so a fresh clone
// explains itself instead of failing silently.
export function SetupNotice() {
  return (
    <div className="container" style={{ paddingTop: 'var(--space-4)' }}>
      <Alert tone="warning" title="Sign-in isn't configured yet">
        <p>
          Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> to <code>web/.env.local</code>{' '}
          (see <code>web/.env.example</code>), then restart <code>npm run dev</code>.
        </p>
      </Alert>
    </div>
  )
}
