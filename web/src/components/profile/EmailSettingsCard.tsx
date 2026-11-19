import { useId, useState } from 'react'
import { ApiError } from '../../api/client'
import { updateMe, type MyProfile } from '../../api/me'
import { Icon } from '../ui/Icon'

// Exchange emails on / off (docs/notifications.md). A switch saves at once, like the photo
// card: it's one clear choice, so it doesn't wait for the form's Save button.
// Which events send an email is the API's rule; this card only describes it.
export function EmailSettingsCard({ enabled, onSaved }: { enabled: boolean; onSaved: (profile: MyProfile) => void }) {
  const [on, setOn] = useState(enabled)
  const [state, setState] = useState<{ kind: 'idle' | 'saving' | 'saved' } | { kind: 'error'; message: string }>({
    kind: 'idle',
  })
  const descriptionId = useId()

  async function toggle() {
    const next = !on
    setState({ kind: 'saving' })
    try {
      const updated = await updateMe({ emailNotifications: next })
      setOn(updated.emailNotifications ?? next)
      onSaved(updated)
      setState({ kind: 'saved' })
    } catch (err) {
      // The switch stays where the server has it; say why in the API's words.
      const message = err instanceof ApiError ? err.message : 'Something went wrong. Please try again.'
      setState({ kind: 'error', message })
    }
  }

  return (
    <section className="card" id="notifications" aria-labelledby="emails-heading">
      <h2 id="emails-heading" className="detail-section-title">
        <Icon name="mail" size={20} /> Emails
      </h2>
      <div className="setting-row">
        <div>
          <p className="setting-row__label">Email me when an exchange needs me</p>
          <p id={descriptionId} className="small muted">
            A new request for your listing, an answer to your request, a meeting to confirm, or a handover to confirm.
            Sent to your university email.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Email me when an exchange needs me"
          aria-describedby={descriptionId}
          className="setting-row__switch"
          disabled={state.kind === 'saving'}
          onClick={toggle}
        >
          <span className="switch" aria-hidden="true">
            <span className="switch__knob" />
          </span>
        </button>
      </div>
      <p className="small muted setting-row__status" role="status">
        {state.kind === 'saved' && (on ? 'Saved. We’ll email you.' : 'Saved. No more exchange emails.')}
      </p>
      {state.kind === 'error' && (
        <p className="small field__error" role="alert">
          {state.message}
        </p>
      )}
    </section>
  )
}
