import { useState } from 'react'
import { cancelDeletion, formatDeletionDay } from '../api/accountDeletion'
import { ApiError } from '../api/client'
import { Alert, Spinner } from '../components/ui/Feedback'
import { Icon } from '../components/ui/Icon'
import { useAuth } from './AuthContext'

// Shown instead of every signed-in page while the account waits to be deleted
// (docs/account-deletion.md D6). The API refuses everything else until then, so this is the
// only thing to do: keep the account, or log out and let the date pass.
export function AccountLeavingScreen({ dueAt }: { dueAt: string }) {
  const { reloadAccount, signOut } = useAuth()
  const [keeping, setKeeping] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function keep() {
    setKeeping(true)
    setError(null)
    try {
      await cancelDeletion()
      reloadAccount() // the profile comes back without `deletion`, so the site opens again
    } catch (err) {
      // NOT_SCHEDULED: already kept in another tab (or too late); reloading shows which.
      if (err instanceof ApiError && err.code === 'NOT_SCHEDULED') return reloadAccount()
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.')
      setKeeping(false)
    }
  }

  return (
    <div className="state-screen">
      <div className="state-screen__inner">
        <span className="icon-circle icon-circle--warning">
          <Icon name="clock" size={28} />
        </span>
        <h1>Your account will be deleted on {formatDeletionDay(dueAt)}</h1>
        <p>
          Until then your posts are hidden from other students and you can't use SwapSpace. After that day your profile,
          photo, contact details and posts are deleted for good.
        </p>
        <p>Changed your mind? Keep your account and everything comes back, except requests that were cancelled.</p>
        {error && (
          <Alert tone="error" title="Couldn't keep your account">
            <p>{error}</p>
          </Alert>
        )}
        <div className="state-screen__actions">
          <button type="button" className="button" onClick={() => void keep()} disabled={keeping}>
            {keeping ? (
              <>
                <Spinner /> Keeping your account…
              </>
            ) : (
              <>
                <Icon name="check" size={18} /> Keep my account
              </>
            )}
          </button>
          <button type="button" className="button button--secondary" onClick={() => void signOut()}>
            <Icon name="logout" size={18} />
            Log out
          </button>
        </div>
      </div>
    </div>
  )
}
