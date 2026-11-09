import { Link } from 'react-router'
import { getExchangeSummary } from '../api/exchanges'
import { getListings, type BrowseFilters } from '../api/listings'
import type { MyProfile } from '../api/me'
import { useAuth } from '../auth/AuthContext'
import { RequireSignedIn } from '../auth/RequireSignedIn'
import { ExchangeMetaGate } from '../components/exchanges/exchangeDisplay'
import { type ExchangeMeta } from '../components/exchanges/exchangeText'
import { ExchangeRow } from '../components/exchanges/ExchangeRow'
import { ListingCard } from '../components/listings/ListingCard'
import { LoadingScreen, Spinner } from '../components/ui/Feedback'
import { Icon, type IconName } from '../components/ui/Icon'
import { displayEmail, emailName } from '../lib/displayEmail'
import { ErrorState } from '../components/ui/StateMessage'
import { initials } from '../lib/initials'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { useLoader } from '../lib/useLoader'

export function HomePage() {
  const { session } = useAuth()
  if (session.status === 'loading') return <LoadingScreen />
  if (session.status === 'signedOut') return <Landing />
  return <RequireSignedIn>{(profile) => <Dashboard profile={profile} />}</RequireSignedIn>
}

/* ------------------------------------------------------------------ */
/* Signed out: what SwapSpace is, and how to join (DESIGN.md PUB-01)    */
/* ------------------------------------------------------------------ */

// A real photo of the campus goes here once we have one we may use (DESIGN.md §6: real
// photos only). Put the file in web/public/images/ and set the path, e.g. '/images/campus.webp'.
const CAMPUS_PHOTO: { src: string; alt: string } | null = null

const STEPS = [
  {
    title: 'Post what you can offer, or what you need',
    text: 'Add a short description, say how you would exchange it, and set when you are usually free.',
  },
  {
    title: 'Browse, or get suggestions that explain themselves',
    text: 'Every suggestion says why it fits, such as a matching category or a need that lines up with an offer.',
  },
  {
    title: 'Send a request, meet, exchange',
    text: 'Once the owner accepts, agree a time and a public place on campus, and follow the status until you both confirm it is done.',
  },
]

const PROMISES: { icon: IconName; title: string; text: string }[] = [
  {
    icon: 'shield',
    title: 'Campus members only',
    text: 'Only students with a verified university email can join, post and request.',
  },
  {
    icon: 'lock',
    title: 'Private by default',
    text: 'Your contact details stay hidden until you and the other person both choose to share them.',
  },
  {
    icon: 'ban',
    title: 'No money, ever',
    text: 'Swap, lend, give away or help for free. Nothing is bought or sold on SwapSpace.',
  },
]

// The hero picture. Until a real campus photo exists: an example of an exchange drawn with
// the site's own components (clearly labelled as an example; never an illustration or
// stock image), so visitors see exactly what they'll use.
function HeroPicture() {
  if (CAMPUS_PHOTO) {
    return (
      <figure className="hero-photo">
        <img src={CAMPUS_PHOTO.src} alt={CAMPUS_PHOTO.alt} width={1600} height={1200} />
      </figure>
    )
  }
  return (
    <figure className="hero-photo">
      <div className="hero-example" aria-hidden="true">
        <p className="eyebrow">Your request to Ali</p>
        <p className="hero-example__title">Casio fx-991ES calculator</p>
        <div className="hero-example__tags">
          <span className="badge badge--info">
            <span className="badge__dot" />
            Accepted
          </span>
          <span className="tag">Lend</span>
          <span className="small muted">Return by Fri 28 Nov</span>
        </div>
        <ol className="stepper stepper--mini">
          {['Requested', 'Accepted', 'Meeting agreed', 'Handed over', 'Completed'].map((step, index) => (
            <li
              key={step}
              className={`stepper__step stepper__step--${index < 3 ? 'done' : index === 3 ? 'next' : 'todo'}`}
            >
              <span className="stepper__marker">{index < 3 ? <Icon name="check" size={12} /> : index + 1}</span>
              <span className="stepper__label">{step}</span>
            </li>
          ))}
        </ol>
        <div className="hero-example__meeting">
          <Icon name="mapPin" size={18} />
          <span>
            <strong>Library entrance</strong>
            <span className="small muted"> · Wed 11:30</span>
          </span>
          <span className="badge badge--success">
            <span className="badge__dot" />
            Confirmed
          </span>
        </div>
      </div>
      <figcaption>Example of an exchange on SwapSpace</figcaption>
    </figure>
  )
}

function Landing() {
  useDocumentTitle('')
  return (
    <>
      <section className="landing-hero" aria-labelledby="hero-heading">
        <div className="container landing-hero__inner">
          <div>
            <h1 id="hero-heading">Share what you know. Exchange what you need.</h1>
            <p className="landing-hero__lead">
              Lend a calculator, trade SQL help for design feedback, pass on last semester's notes. No money changes
              hands, and everything stays between students on your campus.
            </p>
            {/* Everything past this page needs a campus account, so the actions are joining
                and learning more, never links that would bounce visitors to a login. */}
            <div className="landing-hero__actions">
              <Link to="/signup" className="button button--lg">
                Join with campus email
                <Icon name="arrowRight" size={18} />
              </Link>
              <a href="#how" className="button button--lg button--outline">
                How it works
              </a>
            </div>
            <p className="landing-hero__login small muted">
              Already a member? <Link to="/login">Log in</Link>
            </p>
          </div>
          <HeroPicture />
        </div>
      </section>

      <section className="container landing-panels" aria-label="What you can exchange">
        <div className="landing-panel">
          <span className="eyebrow">Resources</span>
          <h2>Things to lend, swap or give away</h2>
          <p>Textbooks, scientific calculators, lab kits, your own notes, a spare charger.</p>
        </div>
        <div className="landing-panel landing-panel--soft">
          <span className="eyebrow">Skills</span>
          <h2>An hour of what you know for an hour of what you don't</h2>
          <p>Tutoring, design feedback, code reviews, language practice, interview prep.</p>
        </div>
      </section>

      <section id="how" className="container section" aria-labelledby="how-heading">
        <div className="section__header">
          <h2 id="how-heading">How an exchange works</h2>
        </div>
        <ol className="steps">
          {STEPS.map((step, index) => (
            <li key={step.title}>
              <span className="steps__number" aria-hidden="true">
                {index + 1}
              </span>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="trust" className="trust-band" aria-labelledby="trust-heading">
        <div className="container trust-band__inner">
          <div className="trust-band__intro">
            <h2 id="trust-heading">Built for one campus, not a marketplace</h2>
            <p>
              Campus membership and the other checks here are signals, not guarantees. Meet in a public place on campus,
              check the item, and use your own judgement.
            </p>
          </div>
          <ul className="trust-band__list">
            {PROMISES.map((promise) => (
              <li key={promise.title}>
                <Icon name={promise.icon} size={22} />
                <h3>{promise.title}</h3>
                <p>{promise.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="container section" aria-labelledby="start-heading">
        <div className="closing-cta">
          <div>
            <h2 id="start-heading">Start with one thing you could lend this week.</h2>
            <p>A textbook, a calculator or an hour of your time. It takes about a minute to post.</p>
          </div>
          <div className="closing-cta__actions">
            <Link to="/signup" className="button button--lg">
              Join with campus email
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Signed in: what needs me, and what's new (DESIGN.md HOME-01).        */
/* Posting lives in the header (Post) and searching on Browse, so Home  */
/* doesn't repeat them. "Suggested for you" arrives with matching (M5). */
/* ------------------------------------------------------------------ */

const NEWEST: BrowseFilters = { type: [], mode: [], availability: [], sort: 'newest', page: 1 }

function Dashboard({ profile }: { profile: MyProfile }) {
  useDocumentTitle('Home')
  const name = profile.displayName ?? emailName(profile.email)

  return (
    <div className="container page page--home">
      <section className="home-head" aria-labelledby="welcome-heading">
        <span className="avatar avatar--lg" aria-hidden="true">
          {initials(profile.displayName, emailName(profile.email))}
        </span>
        <div className="home-head__text">
          <h1 id="welcome-heading">Welcome, {name}</h1>
          {/* Just the email (registration number in capitals), no "Signed in as" label. */}
          <p>{displayEmail(profile.email)}</p>
        </div>
      </section>

      {!profile.displayName && (
        <section className="card setup-card" aria-labelledby="setup-heading">
          <div className="setup-card__text">
            <span className="feature__icon">
              <Icon name="user" size={22} />
            </span>
            <div>
              <h2 id="setup-heading">Finish setting up your profile</h2>
              <p>
                Add a display name so other students know who they're exchanging with. You need one to post or request.
              </p>
            </div>
          </div>
          <Link to="/profile" className="button">
            Set up profile
          </Link>
        </section>
      )}

      <ExchangeMetaGate>
        {(meta) => (
          <div className="home-sections">
            <NeedsYourAction meta={meta} />
            <NewOnCampus meta={meta} />
          </div>
        )}
      </ExchangeMetaGate>
    </div>
  )
}

function NeedsYourAction({ meta }: { meta: ExchangeMeta }) {
  const { state, reload } = useLoader('home-summary', getExchangeSummary)
  return (
    <section className="home-section" aria-labelledby="action-heading">
      <div className="section-head">
        <h2 id="action-heading" className="section-head__title">
          Needs your action
          {state.status === 'ready' && state.data.needsAction.total > 0 && (
            <span className="count-badge">{state.data.needsAction.total}</span>
          )}
        </h2>
        <Link to="/exchanges" className="text-link">
          All exchanges <Icon name="arrowRight" size={16} />
        </Link>
      </div>
      {state.status === 'loading' && (
        <p className="loading-inline" role="status">
          <Spinner /> Checking your exchanges…
        </p>
      )}
      {state.status === 'error' && (
        <ErrorState title="We couldn't check your exchanges" error={state.error} onRetry={reload} />
      )}
      {state.status === 'ready' &&
        (state.data.items.length > 0 ? (
          <>
            <ul className="exchange-list">
              {state.data.items.map((exchange) => (
                <ExchangeRow key={exchange.id} exchange={exchange} meta={meta} />
              ))}
            </ul>
            {state.data.needsAction.total > state.data.items.length && (
              <p className="small muted">
                And {state.data.needsAction.total - state.data.items.length} more on your{' '}
                <Link to="/exchanges">Exchanges</Link> page.
              </p>
            )}
          </>
        ) : (
          <p className="caught-up">
            <Icon name="checkCircle" size={20} />
            <span>
              You're all caught up. When someone requests one of your listings or answers your request, it shows up
              here.
            </span>
          </p>
        ))}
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
          <ul className="listing-grid">
            {state.data.items.map((listing) => (
              <li key={listing.id}>
                <ListingCard listing={listing} options={meta.options} href={`/listings/${listing.id}`} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Nothing posted yet. Be the first: use Post at the top of the page.</p>
        ))}
    </section>
  )
}
