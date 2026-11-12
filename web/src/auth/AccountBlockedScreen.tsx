import { getAuthConfig } from '../api/authConfig'
import { Icon } from '../components/ui/Icon'
import { displayEmail } from '../lib/displayEmail'
import { useLoader } from '../lib/useLoader'
import { useAuth } from './AuthContext'

// Shown when our API says "signed in, but not allowed" (403).
export function AccountBlockedScreen({ code, message }: { code: string; message: string }) {
  const { session, signOut } = useAuth()
  const email = session.status === 'signedIn' ? displayEmail(session.email) : ''
  const suspended = code === 'ACCOUNT_SUSPENDED'
  // Where a suspended student can write (docs/moderation.md §4a). Public, so it works while
  // every signed-in request is refused. The API's message already names the address; this
  // adds a button that opens the mail app.
  const config = useLoader('auth-config', getAuthConfig)
  const supportEmail = suspended && config.state.status === 'ready' ? config.state.data.supportEmail : null

  return (
    <div className="state-screen">
      <div className="state-screen__inner">
        <span className={`icon-circle icon-circle--${suspended ? 'danger' : 'warning'}`}>
          <Icon name={suspended ? 'ban' : 'mail'} size={28} />
        </span>
        <h1>{suspended ? 'You can\u2019t use SwapSpace right now' : 'Campus email required'}</h1>
        <p>{message}</p>
        {!suspended && email && (
          <p>
            You're signed in as <strong>{email}</strong>. Log out and sign up again with your university email.
          </p>
        )}
        <div className="state-screen__actions">
          {supportEmail && (
            <a
              className="button"
              href={`mailto:${supportEmail}?subject=${encodeURIComponent('Suspended account: please review')}`}
            >
              <Icon name="mail" size={18} />
              Email {supportEmail}
            </a>
          )}
          <button
            type="button"
            className={supportEmail ? 'button button--secondary' : 'button'}
            onClick={() => void signOut()}
          >
            <Icon name="logout" size={18} />
            Log out
          </button>
        </div>
      </div>
    </div>
  )
}
