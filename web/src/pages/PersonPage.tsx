import { Link, useParams } from 'react-router'
import { ApiError } from '../api/client'
import { getProfile, getProfileOptions, labelOf, type DetailField, type PublicProfile } from '../api/profiles'
import { RequireSignedIn } from '../auth/RequireSignedIn'
import { ReportAction } from '../components/reports/ReportAction'
import { LoadingScreen } from '../components/ui/Feedback'
import { Icon } from '../components/ui/Icon'
import { EmptyState, ErrorState } from '../components/ui/StateMessage'
import { formatDate } from '../lib/format'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { useLoader } from '../lib/useLoader'
import { EditableAvatar, EditPhotoLink } from '../components/profile/EditableAvatar'
import { Avatar } from '../components/ui/Avatar'

// PRF-02 A student's profile (/people/:id), as YOU may see it. The API already removed the
// details their owner doesn't share with you; this page only lays out what arrived.
export function PersonPage() {
  return <RequireSignedIn>{() => <Person />}</RequireSignedIn>
}

function Person() {
  const { id = '' } = useParams()
  const { state, reload } = useLoader(`person:${id}`, () => getProfile(id))
  useDocumentTitle(state.status === 'ready' ? state.data.displayName : 'Profile')

  if (state.status === 'loading') return <LoadingScreen message="Loading profile…" />
  if (state.status === 'error') {
    return (
      <div className="container page">
        {state.error instanceof ApiError && state.error.status === 404 ? (
          <EmptyState
            icon="user"
            title="Profile not found"
            action={
              <Link to="/listings" className="button button--secondary">
                Browse listings
              </Link>
            }
          >
            This student may not have set up their profile yet, or the link is wrong.
          </EmptyState>
        ) : (
          <ErrorState title="We couldn't load this profile" error={state.error} onRetry={reload} />
        )}
      </div>
    )
  }
  return <PersonView person={state.data} />
}

function PersonView({ person }: { person: PublicProfile }) {
  const isMe = person.viewerCan.edit
  const { programme, semester, languages, gender } = person.details
  // Your own page says who sees each detail ("Exchange partners").
  const options = useLoader('profile-options', getProfileOptions)
  const seenBy = (field: DetailField) => {
    if (!person.visibility || options.state.status !== 'ready') return null
    return labelOf(options.state.data.visibilities, person.visibility[field])
  }

  const rows: { field: DetailField; label: string; value: string }[] = []
  if (programme) rows.push({ field: 'programme', label: 'Programme', value: `${programme.name} (${programme.code})` })
  if (semester) rows.push({ field: 'semester', label: 'Semester', value: semester.label })
  if (languages.length > 0)
    rows.push({ field: 'languages', label: 'Languages', value: languages.map((l) => l.label).join(', ') })
  if (gender) rows.push({ field: 'gender', label: 'Gender', value: gender.label })

  return (
    <div className="container page person-page">
      {isMe && (
        <p className="status-line person-page__own" role="note">
          <Icon name="info" size={18} />
          <span>
            This is your public profile. Each detail shows who can see it. <Link to="/profile">Edit your profile</Link>
          </span>
        </p>
      )}

      <section className="card person-card" aria-labelledby="person-name">
        {isMe ? (
          <EditableAvatar action={<EditPhotoLink hasPhoto={Boolean(person.photoUrl)} />}>
            <Avatar name={person.displayName} fallback={'S'} photoUrl={person.photoUrl} size="xl" />
          </EditableAvatar>
        ) : (
          <Avatar name={person.displayName} fallback={'S'} photoUrl={person.photoUrl} size="xl" />
        )}
        <div className="person-card__text">
          <h1 id="person-name" className="person-card__name">
            {person.displayName}
          </h1>
          {person.headline && <p className="person-card__headline">{person.headline}</p>}
          <p className="small muted person-card__facts">
            {[person.campus?.name, `Member since ${formatDate(person.memberSince)}`].filter(Boolean).join(' · ')}
          </p>
          {person.youExchanged && (
            <p className="person-card__badges">
              <span className="badge badge--success">
                <Icon name="swap" size={14} /> You've exchanged before
              </span>
            </p>
          )}
        </div>
      </section>

      <div className="person-layout">
        <div className="person-main">
          <section className="card" aria-labelledby="person-about">
            <h2 id="person-about" className="detail-section-title">
              <Icon name="user" size={20} /> About
            </h2>
            {person.bio ? <p className="person-bio">{person.bio}</p> : <p className="muted">No bio yet.</p>}
          </section>

          <section className="card" aria-labelledby="person-details">
            <h2 id="person-details" className="detail-section-title">
              <Icon name="book" size={20} /> Study and languages
            </h2>
            {rows.length > 0 ? (
              <dl className="detail-list">
                {rows.map((row) => (
                  <div key={row.field}>
                    <dt>{row.label}</dt>
                    <dd>
                      {row.value}
                      {seenBy(row.field) && (
                        <span className="detail-list__note">
                          <Icon name={person.visibility?.[row.field] === 'everyone' ? 'users' : 'lock'} size={14} />{' '}
                          {seenBy(row.field)}
                        </span>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="muted">{isMe ? 'You haven’t added any details yet.' : 'Nothing shared with you yet.'}</p>
            )}
          </section>
        </div>

        <aside className="person-aside">
          <section className="card" aria-labelledby="person-activity">
            <h2 id="person-activity" className="editor-aside__label">
              On SwapSpace
            </h2>
            <ul className="person-stats">
              <li>
                <strong className="tabular">{person.activeListings}</strong>{' '}
                {person.activeListings === 1 ? 'active listing' : 'active listings'}
              </li>
              <li>
                <strong className="tabular">{person.openNeeds}</strong>{' '}
                {person.openNeeds === 1 ? 'open need' : 'open needs'}
              </li>
            </ul>
            <p className="small muted person-aside__trust">
              Being a campus member is a signal, not a safety guarantee. Meet at a listed campus spot.
            </p>
            {person.viewerCan.report && (
              <div className="person-aside__report">
                <ReportAction
                  target={{ type: 'user', id: person.id }}
                  label={`Report ${person.displayName}`}
                  title={`Report ${person.displayName}`}
                />
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  )
}
