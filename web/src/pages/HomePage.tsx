import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import type { MyProfile } from '../api/me'
import { useAuth } from '../auth/AuthContext'
import { RequireSignedIn } from '../auth/RequireSignedIn'
import { LoadingScreen } from '../components/ui/Feedback'
import { Icon, type IconName } from '../components/ui/Icon'
import { displayEmail, emailName } from '../lib/displayEmail'
import { initials } from '../lib/initials'
import { useDocumentTitle } from '../lib/useDocumentTitle'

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
    title: 'List what you can offer',
    text: 'Add a short description, say how you would exchange it, and set when you are usually free.',
  },
  {
    title: 'Browse, or get suggestions that explain themselves',
    text: 'Every suggestion says why it fits, such as a matching category or a need that lines up with an offer.',
  },
  {
    title: 'Agree a meeting, then exchange',
    text: 'Once the owner accepts, agree a time and a public place on campus, and follow the status until it is done.',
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

// The hero picture. Until a real campus photo exists: a plain panel with an example of an
// agreed handover, clearly labelled as an example (never an illustration or stock image).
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
      <div className="hero-photo__card">
        <span className="feature__icon" style={{ margin: 0 }}>
          <Icon name="mapPin" size={20} />
        </span>
        <div>
          <p className="hero-photo__meta">Handover agreed</p>
          <p className="hero-photo__title">A public spot on campus · Wed 10:00</p>
        </div>
      </div>
      <div className="hero-photo__card">
        <span className="feature__icon" style={{ margin: 0 }}>
          <Icon name="box" size={20} />
        </span>
        <div>
          <p className="hero-photo__title">Casio fx-991ES calculator</p>
          <p className="hero-photo__meta">Lend · between two students</p>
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
            <div className="landing-hero__actions">
              <Link to="/listings" className="button button--lg">
                Browse resources
                <Icon name="arrowRight" size={18} />
              </Link>
              <Link to="/post" className="button button--lg button--outline">
                <Icon name="plus" size={18} />
                Offer something
              </Link>
            </div>
            <ul className="check-list">
              <li>
                <Icon name="check" size={16} />
                Free, always
              </li>
              <li>
                <Icon name="check" size={16} />
                Campus students only
              </li>
              <li>
                <Icon name="check" size={16} />
                Contact details stay private
              </li>
            </ul>
          </div>
          <HeroPicture />
        </div>
      </section>

      <section className="container landing-panels" aria-label="What you can exchange">
        <div className="landing-panel">
          <span className="eyebrow">Resources</span>
          <h2>Things to lend, swap or give away</h2>
          <p>Textbooks, scientific calculators, lab kits, your own notes, a spare charger.</p>
          <Link to="/listings?type=physical_resource,digital_resource" className="text-link">
            Browse listings
            <Icon name="arrowRight" size={16} />
          </Link>
        </div>
        <div className="landing-panel landing-panel--soft">
          <span className="eyebrow">Skills</span>
          <h2>An hour of what you know for an hour of what you don't</h2>
          <p>Tutoring, design feedback, code reviews, language practice, interview prep.</p>
          <Link to="/listings?type=skill" className="text-link">
            Browse skills and help
            <Icon name="arrowRight" size={16} />
          </Link>
        </div>
      </section>

      <section id="how" className="container section" aria-labelledby="how-heading">
        <div className="section__header">
          <h2 id="how-heading">How a swap works</h2>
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
            <h2 id="trust-heading">Campus members only. Private by default. No money, ever.</h2>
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
            <Link to="/listings" className="button button--lg button--secondary">
              Browse first
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Signed in: your starting point (DESIGN.md HOME-01)                   */
/* "Needs your action" and "Suggested for you" arrive with the exchange */
/* screens (M4c) and matching (M5).                                     */
/* ------------------------------------------------------------------ */

const TILES: { to: string; icon: IconName; title: string; sub: string }[] = [
  {
    to: '/listings?type=physical_resource,digital_resource',
    icon: 'box',
    title: 'Resources',
    sub: 'Books, notes, equipment',
  },
  {
    to: '/listings?type=skill',
    icon: 'lightbulb',
    title: 'Skills and help',
    sub: 'Tutoring, reviews, lessons',
  },
  {
    to: '/me/listings',
    icon: 'list',
    title: 'My posts',
    sub: 'Edit, archive or close them',
  },
]

function Dashboard({ profile }: { profile: MyProfile }) {
  useDocumentTitle('Home')
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const name = profile.displayName ?? emailName(profile.email)

  function search(event: FormEvent) {
    event.preventDefault()
    const q = query.trim()
    void navigate(q ? `/listings?q=${encodeURIComponent(q)}` : '/listings')
  }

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
        <Link to="/post" className="button button--lg">
          <Icon name="plus" size={18} />
          Post something
        </Link>
      </section>

      <form className="search-box search-box--home" role="search" onSubmit={search}>
        <label htmlFor="home-search" className="visually-hidden">
          Search listings and needs
        </label>
        <Icon name="search" size={20} className="search-box__icon" />
        <input
          id="home-search"
          className="input search-box__input"
          type="search"
          placeholder="Search for a book, a skill, a calculator"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <button type="submit" className="button button--lg">
          Search
        </button>
      </form>

      {!profile.displayName && (
        <section className="card setup-card" aria-labelledby="setup-heading" style={{ marginTop: 'var(--space-6)' }}>
          <div className="setup-card__text">
            <span className="feature__icon">
              <Icon name="user" size={22} />
            </span>
            <div>
              <h2 id="setup-heading">Finish setting up your profile</h2>
              <p>Add a display name so other students know who they're exchanging with.</p>
            </div>
          </div>
          <Link to="/profile" className="button">
            Set up profile
          </Link>
        </section>
      )}

      <nav className="home-tiles" aria-label="Start here">
        {TILES.map((tile) => (
          <Link key={tile.title} to={tile.to} className="card card--interactive home-tile">
            <span className="feature__icon">
              <Icon name={tile.icon} size={22} />
            </span>
            <span className="home-tile__text">
              <span className="home-tile__title">{tile.title}</span>
              <span className="home-tile__sub">{tile.sub}</span>
            </span>
          </Link>
        ))}
      </nav>
    </div>
  )
}
