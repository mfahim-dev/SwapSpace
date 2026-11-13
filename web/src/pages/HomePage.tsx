import { Link } from 'react-router'
import { getExchangeSummary } from '../api/exchanges'
import { getListings, getMyListings, loadListingMeta, type BrowseFilters } from '../api/listings'
import { getMyNeeds } from '../api/needs'
import type { MyProfile } from '../api/me'
import { useAuth } from '../auth/AuthContext'
import { RequireSignedIn } from '../auth/RequireSignedIn'
import { ExchangeMetaGate } from '../components/exchanges/exchangeDisplay'
import { type ExchangeMeta } from '../components/exchanges/exchangeText'
import { ExchangeRow } from '../components/exchanges/ExchangeRow'
import { ListingCard, type ListingCardData } from '../components/listings/ListingCard'
import { NeedCard, type NeedCardData } from '../components/listings/NeedCard'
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

// The two kinds of offers (and needs), each with real-world examples.
const PANELS: { icon: IconName; eyebrow: string; title: string; text: string; examples: string[]; soft?: boolean }[] = [
  {
    icon: 'box',
    eyebrow: 'Resources',
    title: 'Things to lend, swap or give away',
    text: 'Lend it for a week, swap it for something you need, or pass it on to someone who will use it.',
    examples: ['Textbooks', 'Scientific calculators', 'Lab kits', 'Your own notes', 'Chargers'],
  },
  {
    icon: 'lightbulb',
    eyebrow: 'Skills',
    title: "An hour of what you know for an hour of what you don't",
    text: 'Trade help for help, or offer it for free. Online or at a campus spot, as you both prefer.',
    examples: ['Tutoring', 'Code reviews', 'Design feedback', 'Language practice', 'Interview prep'],
    soft: true,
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

// Sample data for "How it works", drawn with the real NeedCard and ListingCard (DESIGN.md
// PUB-01) and labelled as a sample. Fictional people; never shown as real posts.
const SAMPLE_NEED: NeedCardData = {
  title: 'Scientific calculator for the Discrete Maths final',
  description: 'Mine broke last week. I only need it for the exam on the 20th and can return it the same day.',
  desiredTypes: ['physical_resource'],
  acceptableModes: ['lend'],
  status: 'open',
  owner: { id: 'sample-sara', displayName: 'Sara K.' },
  createdAt: '2026-11-08T10:00:00.000Z',
  category: { name: 'Mathematics & Statistics' },
}
const SAMPLE_LISTING: ListingCardData = {
  type: 'physical_resource',
  title: 'Casio fx-991ES calculator',
  description: 'Works perfectly, with its cover. Happy to lend it for exams.',
  exchangeModes: ['lend'],
  condition: 'good',
  status: 'active',
  owner: { id: 'sample-ali', displayName: 'Ali R.' },
  createdAt: '2026-11-07T10:00:00.000Z',
  category: { name: 'Mathematics & Statistics' },
}

// Shown only when the (public) labels load; the numbered steps above already explain it.
function HowItWorksSample() {
  const { state } = useLoader('listing-meta', loadListingMeta)
  if (state.status !== 'ready') return null
  return (
    <figure className="how-sample">
      <div className="how-sample__pair">
        <NeedCard need={SAMPLE_NEED} options={state.data.options} />
        <p className="how-sample__link">
          <Icon name="swap" size={20} />
          <span>Suggested to Sara, with the reason: “Matches your need for a calculator”</span>
        </p>
        <ListingCard listing={SAMPLE_LISTING} options={state.data.options} />
      </div>
      <figcaption className="small muted">
        Sample posts, not real students: a need, and an offer that fits it.
      </figcaption>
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
        {PANELS.map((panel) => (
          <div key={panel.eyebrow} className={`landing-panel${panel.soft ? ' landing-panel--soft' : ''}`}>
            <span className="landing-panel__icon" aria-hidden="true">
              <Icon name={panel.icon} size={22} />
            </span>
            <span className="eyebrow">{panel.eyebrow}</span>
            <h2>{panel.title}</h2>
            <p>{panel.text}</p>
            {/* Examples, so visitors see at a glance what fits (tags, not chips: not clickable). */}
            <ul className="tag-list landing-panel__tags" aria-label={`${panel.eyebrow}, for example`}>
              {panel.examples.map((example) => (
                <li key={example} className="tag">
                  {example}
                </li>
              ))}
            </ul>
          </div>
        ))}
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
        <HowItWorksSample />
      </section>

      {/* Contained like every other section (it used to run edge to edge, wider than the content). */}
      <section id="trust" className="container trust-section" aria-labelledby="trust-heading">
        <div className="trust-band trust-band__inner">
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
              <Icon name="arrowRight" size={18} />
            </Link>
          </div>
        </div>
      </section>
    </>
  )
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
            size="lg"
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
