import { Link } from 'react-router'
import { getExchangeSummary } from '../api/exchanges'
import { getListings, getMyListings, type BrowseFilters } from '../api/listings'
import { getMyNeeds } from '../api/needs'
import type { MyProfile } from '../api/me'
import { useAuth } from '../auth/AuthContext'
import { RequireSignedIn } from '../auth/RequireSignedIn'
import { ExchangeMetaGate } from '../components/exchanges/exchangeDisplay'
import { type ExchangeMeta } from '../components/exchanges/exchangeText'
import { ExchangeRow } from '../components/exchanges/ExchangeRow'
import { ListingCard } from '../components/listings/ListingCard'
import { SuggestionList } from '../components/matches/SuggestionList'
import { LoadingScreen, Spinner } from '../components/ui/Feedback'
import { Icon, type IconName } from '../components/ui/Icon'
import { displayEmail, emailName } from '../lib/displayEmail'
import { ErrorState } from '../components/ui/StateMessage'
import { ProfileSetupCard } from '../components/ui/ProfileSetupCard'
import { missingForProfile } from '../lib/profileComplete'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { useLoader } from '../lib/useLoader'
import { EditableAvatar, EditPhotoLink } from '../components/profile/EditableAvatar'
import { Avatar } from '../components/ui/Avatar'
import { Landing } from './landing/Landing'

export function HomePage() {
  const { session } = useAuth()
  if (session.status === 'loading') return <LoadingScreen />
  if (session.status === 'signedOut') return <Landing />
  return <RequireSignedIn>{(profile) => <Dashboard profile={profile} />}</RequireSignedIn>
}

/* ------------------------------------------------------------------ */
/* Signed in: a calm dashboard that answers "what should I do now?" (DESIGN.md HOME-01).  */
/* Posting lives in the header and searching on Browse, so Home never repeats them.        */
/* HCI: visibility of status (the overview counts), recognition over recall (clear entry   */
/* points), and no empty void — content (New on campus) is always there. "Suggested for   */
/* you" (M5) sits below the action rows and is labelled Optional (DESIGN.md §7.1).          */
/* --------------------------------------------------------------------------------------- */

const NEWEST: BrowseFilters = { type: [], mode: [], availability: [], sort: 'newest', page: 1 }

function Dashboard({ profile }: { profile: MyProfile }) {
  useDocumentTitle('Home')

  return (
    <div className="container page page--home">
      <section className="home-welcome" aria-labelledby="welcome-heading">
        {/* Your own avatar: the pencil goes to the photo settings on your profile. */}
        <EditableAvatar action={<EditPhotoLink hasPhoto={Boolean(profile.photo?.url)} />}>
          <Avatar
            name={profile.displayName}
            fallback={emailName(profile.email)}
            photoUrl={profile.photo?.url}
            size="xl"
          />
        </EditableAvatar>
        <div className="home-welcome__text">
          <h1 id="welcome-heading">Welcome back, {profile.displayName?.trim() || emailName(profile.email)}</h1>
          {/* Just the email (registration number in capitals), no "Signed in as" label. */}
          <p>{displayEmail(profile.email)}</p>
        </div>
      </section>

      {missingForProfile(profile) && (
        <ProfileSetupCard
          title="Finish setting up your profile"
          missing={missingForProfile(profile)!}
          why={`Add ${missingForProfile(profile)} so other students know who they're exchanging with and where. You need ${missingForProfile(profile) === 'your campus' ? 'it' : 'them'} to post or request.`}
        />
      )}

      <ExchangeMetaGate>
        {(meta) => (
          <div className="home-sections">
            <Overview meta={meta} />
            <SuggestedForYou meta={meta} />
            <NewOnCampus meta={meta} />
          </div>
        )}
      </ExchangeMetaGate>
    </div>
  )
}

const OPEN = ['pending', 'accepted', 'in_progress'] as const
const sumOpen = (counts: Record<string, number>) => OPEN.reduce((n, status) => n + (counts[status] ?? 0), 0)

interface Stat {
  key: string
  label: string
  value: number | string
  icon: IconName
  to: string
  highlight?: boolean
  hint: string
}

// The exchange summary is the heart of the dashboard; the posts count is secondary. They run
// in parallel, but a failure of my-listings/my-needs must NOT hide the exchanges that need the
// user's action — so the posts count falls back to null instead of rejecting the whole load.
async function loadHome() {
  const [summary, posts] = await Promise.all([
    getExchangeSummary(),
    Promise.all([getMyListings({ status: 'active' }), getMyNeeds({ status: 'open' })])
      .then(([listings, needs]) => listings.total + needs.total)
      .catch(() => null),
  ])
  const open = sumOpen(summary.counts.received) + sumOpen(summary.counts.sent)
  const yourMove = summary.needsAction.total
  return { summary, posts, yourMove, waiting: Math.max(0, open - yourMove) } // open splits: your move + waiting
}

// The overview: three counts (your move + waiting on others = all open exchanges, so they
// never overlap), then the exchanges that need you, if any. Replaces the old empty "caught
// up" card that dominated the page with nothing in it.
function Overview({ meta }: { meta: ExchangeMeta }) {
  const { state, reload } = useLoader('home-overview', loadHome)

  if (state.status === 'loading') {
    return (
      <p className="loading-inline" role="status">
        <Spinner /> Loading your dashboard…
      </p>
    )
  }
  if (state.status === 'error') {
    return <ErrorState title="We couldn't load your dashboard" error={state.error} onRetry={reload} />
  }

  const { summary, posts, yourMove, waiting } = state.data
  const stats: Stat[] = [
    {
      key: 'move',
      label: 'Your move',
      value: yourMove,
      icon: 'arrowRight',
      to: '/exchanges',
      highlight: yourMove > 0,
      hint: yourMove > 0 ? 'need you now' : 'all caught up',
    },
    {
      key: 'waiting',
      label: 'Waiting on others',
      value: waiting,
      icon: 'clock',
      to: '/exchanges',
      hint: waiting === 0 ? 'nothing waiting' : 'in progress',
    },
    {
      key: 'posts',
      label: 'Your posts',
      value: posts ?? '\u2014',
      icon: 'box',
      to: '/me/listings',
      hint: posts === null ? 'count unavailable' : 'offers and needs',
    },
  ]

  return (
    <>
      <section aria-label="Your activity">
        <ul className="stat-grid">
          {stats.map((stat) => (
            <li key={stat.key}>
              <Link to={stat.to} className={`stat-tile${stat.highlight ? ' stat-tile--go' : ''}`}>
                <span className="stat-tile__top">
                  <span className="stat-tile__icon" aria-hidden="true">
                    <Icon name={stat.icon} size={18} />
                  </span>
                  <span className="stat-tile__value">{stat.value}</span>
                </span>
                <span className="stat-tile__label">{stat.label}</span>
                <span className="stat-tile__hint small">{stat.hint}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {summary.items.length > 0 && (
        <section className="home-section" aria-labelledby="action-heading">
          <div className="section-head">
            <h2 id="action-heading" className="section-head__title">
              Needs your action
              <span className="count-badge">{summary.needsAction.total}</span>
            </h2>
            <Link to="/exchanges" className="text-link">
              All exchanges <Icon name="arrowRight" size={16} />
            </Link>
          </div>
          <ul className="exchange-list">
            {summary.items.map((exchange) => (
              <ExchangeRow key={exchange.id} exchange={exchange} meta={meta} />
            ))}
          </ul>
          {summary.needsAction.total > summary.items.length && (
            <p className="small muted">
              And {summary.needsAction.total - summary.items.length} more on your <Link to="/exchanges">Exchanges</Link>{' '}
              page.
            </p>
          )}
        </section>
      )}
    </>
  )
}

// The top 3 across all my open needs, quieter than "Needs your action" (it's optional).
function SuggestedForYou({ meta }: { meta: ExchangeMeta }) {
  return (
    <section className="home-section" aria-labelledby="suggested-heading">
      <div className="section-head">
        <h2 id="suggested-heading" className="section-head__title">
          Suggested for you
          <span className="badge badge--neutral">Optional</span>
        </h2>
        <Link to="/suggestions" className="text-link">
          All suggestions <Icon name="arrowRight" size={16} />
        </Link>
      </div>
      <SuggestionList
        options={meta.options}
        limit={3}
        showNeed
        from="/"
        empty={
          <p className="muted">
            Nothing to suggest right now. Suggestions appear when an offer fits one of your open needs.{' '}
            <Link to="/needs/new">Post a need</Link>
          </p>
        }
      />
    </section>
  )
}

function NewOnCampus({ meta }: { meta: ExchangeMeta }) {
  const { state, reload } = useLoader('home-newest', () => getListings(NEWEST, 3))
  return (
    <section className="home-section" aria-labelledby="new-heading">
      <div className="section-head">
        <h2 id="new-heading" className="section-head__title">
          New on campus
        </h2>
        <Link to="/listings" className="text-link">
          Browse everything <Icon name="arrowRight" size={16} />
        </Link>
      </div>
      {state.status === 'loading' && (
        <p className="loading-inline" role="status">
          <Spinner /> Loading…
        </p>
      )}
      {state.status === 'error' && (
        <ErrorState title="We couldn't load new listings" error={state.error} onRetry={reload} />
      )}
      {state.status === 'ready' &&
        (state.data.items.length > 0 ? (
          <ul className="listing-grid listing-grid--browse">
            {state.data.items.map((listing) => (
              <li key={listing.id}>
                <ListingCard listing={listing} options={meta.options} href={`/listings/${listing.id}`} />
              </li>
            ))}
          </ul>
        ) : (
          // Post is in the header on wide screens and in the tab bar on phones, so link it here.
          <p className="muted">
            Nothing posted yet. Be the first: <Link to="/post">post something</Link>.
          </p>
        ))}
    </section>
  )
}
