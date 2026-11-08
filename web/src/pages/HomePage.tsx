import { Link } from 'react-router'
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
/* Signed out: what SwapSpace is, and how to join                      */
/* ------------------------------------------------------------------ */

const STEPS = [
  { title: 'Post what you have or need', text: 'A book, your notes, an hour of tutoring. Or ask for exactly what you’re looking for.' },
  { title: 'See suggestions that fit', text: 'SwapSpace suggests matches and tells you why each one fits your need.' },
  { title: 'Exchange step by step', text: 'Propose, accept, hand over. Every exchange shows its status until it’s completed.' },
]

const PROMISES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'shield', title: 'Campus members only', text: 'Every account is a confirmed university email, so you’re always swapping with fellow students.' },
  { icon: 'lock', title: 'Private by default', text: 'Your email and contact details are never shown publicly. You decide what to share.' },
  { icon: 'coins', title: 'No money, ever', text: 'No payments, bidding or wallets. Swap, lend, give away, or trade skills.' },
]

const LIFECYCLE: { label: string; state: 'done' | 'current' | 'todo' }[] = [
  { label: 'Pending', state: 'done' },
  { label: 'Accepted', state: 'done' },
  { label: 'In progress', state: 'current' },
  { label: 'Completed', state: 'todo' },
]

// An example exchange and an example suggestion (fictional), showing the two ideas that make
// SwapSpace different: a visible exchange lifecycle and suggestions that explain themselves.
// Decorative only, so it's hidden from screen readers (the text around it says the same).
function Showcase() {
  return (
    <div className="showcase" aria-hidden="true">
      <div className="mock-card">
        <div className="mock-exchange__head">
          <span className="mock-label">Exchange</span>
          <span className="badge badge--info">
            <span className="badge__dot" />
            In progress
          </span>
        </div>
        <div className="mock-exchange__people">
          <div className="person">
            <span className="avatar">AK</span>
            <div>
              <p className="person__name">Ali K.</p>
              <p className="person__item">Database Systems textbook</p>
            </div>
          </div>
          <span className="swap-icon">
            <Icon name="swap" size={18} />
          </span>
          <div className="person person--end">
            <span className="avatar avatar--teal">SK</span>
            <div>
              <p className="person__name">Sara K.</p>
              <p className="person__item">1 hour of Python help</p>
            </div>
          </div>
        </div>
        <ol className="stepper">
          {LIFECYCLE.map((step) => (
            <li key={step.label} className={step.state === 'todo' ? undefined : `is-${step.state}`}>
              <span className="stepper__dot">{step.state === 'done' && <Icon name="check" size={12} strokeWidth={3} />}</span>
              {step.label}
            </li>
          ))}
        </ol>
      </div>

      <div className="mock-card mock-suggestion">
        <span className="mock-suggestion__icon">
          <Icon name="sparkles" size={20} />
        </span>
        <div className="mock-suggestion__body">
          <p className="mock-suggestion__title">Suggested for you · SQL help</p>
          <p className="mock-suggestion__reason">“Matches your need for database tutoring”</p>
        </div>
        <span className="score">99</span>
      </div>
    </div>
  )
}

function Landing() {
  useDocumentTitle('')
  return (
    <>
      <section className="hero" aria-labelledby="hero-heading">
        <div className="container hero__inner">
          <div>
            <p className="eyebrow">
              <span className="eyebrow__tag">New</span>
              The campus exchange, for students
            </p>
            <h1 id="hero-heading">
              Share what you <span className="serif-accent">know</span>.{' '}
              <span className="gradient-text">Exchange what you need.</span>
            </h1>
            <p className="hero__lead">
              Textbooks, calculators, notes and skills, swapped between students on your campus. No money, just people
              helping each other.
            </p>
            <div className="hero__actions">
              <Link to="/signup" className="button button--lg">
                Create your account
                <Icon name="arrowRight" size={18} />
              </Link>
              <Link to="/login" className="button button--lg button--secondary">
                Log in
              </Link>
            </div>
            <ul className="hero__note">
              <li>
                <Icon name="checkCircle" size={16} />
                University email only
              </li>
              <li>
                <Icon name="checkCircle" size={16} />
                Free, no payments
              </li>
              <li>
                <Icon name="checkCircle" size={16} />
                Private by default
              </li>
            </ul>
          </div>
          <Showcase />
        </div>
      </section>

      <section className="section" aria-labelledby="how-heading">
        <div className="container">
          <div className="section__header">
            <span className="section__kicker gradient-text">How it works</span>
            <h2 id="how-heading">
              From “I need this” to “thanks, <span className="serif-accent">got it</span>”
            </h2>
            <p>Three simple steps, with the status visible the whole way.</p>
          </div>
          <ol className="grid-3" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {STEPS.map((step, index) => (
              <li key={step.title} className="card card--interactive feature">
                <span className="step-number" aria-hidden="true">
                  {index + 1}
                </span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section" aria-labelledby="trust-heading" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className="section__header">
            <span className="section__kicker gradient-text">Built on trust</span>
            <h2 id="trust-heading">A safe, simple place to help each other out</h2>
          </div>
          <div className="grid-3">
            {PROMISES.map((promise) => (
              <div key={promise.title} className="card card--interactive feature">
                <span className="feature__icon">
                  <Icon name={promise.icon} size={22} />
                </span>
                <h3>{promise.title}</h3>
                <p>{promise.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className="cta-band">
            <h2>
              Ready to <span className="serif-accent">swap</span>?
            </h2>
            <p>Create your account with your university email. It takes less than a minute.</p>
            <Link to="/signup" className="button button--lg button--light">
              Get started
              <Icon name="arrowRight" size={18} />
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Signed in: your starting point                                      */
/* ------------------------------------------------------------------ */

const COMING_SOON: { icon: IconName; title: string; text: string }[] = [
  { icon: 'shield', title: 'Reporting', text: 'Report a listing or a user; moderators review every report.' },
  { icon: 'sparkles', title: 'Suggestions', text: 'See listings that fit your needs, with the reason for each match.' },
  { icon: 'swap', title: 'Exchanges', text: 'Send proposals and follow each one from pending to completed.' },
]

function Dashboard({ profile }: { profile: MyProfile }) {
  useDocumentTitle('Home')
  const name = profile.displayName ?? emailName(profile.email)

  return (
    <div className="container page">
      <section className="welcome" aria-labelledby="welcome-heading">
        <span className="avatar avatar--lg" aria-hidden="true">
          {initials(profile.displayName, emailName(profile.email))}
        </span>
        <div className="welcome__text">
          <h1 id="welcome-heading">Welcome, {name}</h1>
          {/* Just the email (registration number in capitals), no "Signed in as" label. */}
          <p className="welcome__email">{displayEmail(profile.email)}</p>
        </div>
      </section>

      {!profile.displayName && (
        <section className="card card--elevated setup-card" aria-labelledby="setup-heading">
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
            <Icon name="arrowRight" size={18} />
          </Link>
        </section>
      )}

      <div className="section-title">
        <h2>Get started</h2>
      </div>
      <div className="quick-actions">
        <Link to="/listings" className="card card--interactive quick-action">
          <span className="feature__icon">
            <Icon name="search" size={22} />
          </span>
          <span>
            <span className="quick-action__title">Browse</span>
            <span className="quick-action__text">What students offer, and what they're looking for.</span>
          </span>
          <Icon name="arrowRight" size={18} className="quick-action__arrow" />
        </Link>
        <Link to="/post" className="card card--interactive quick-action">
          <span className="feature__icon">
            <Icon name="plus" size={22} />
          </span>
          <span>
            <span className="quick-action__title">Post</span>
            <span className="quick-action__text">Offer something, or ask for what you need.</span>
          </span>
          <Icon name="arrowRight" size={18} className="quick-action__arrow" />
        </Link>
        <Link to="/me/listings" className="card card--interactive quick-action">
          <span className="feature__icon">
            <Icon name="list" size={22} />
          </span>
          <span>
            <span className="quick-action__title">My posts</span>
            <span className="quick-action__text">Your listings and needs: edit, archive or close them.</span>
          </span>
          <Icon name="arrowRight" size={18} className="quick-action__arrow" />
        </Link>
      </div>

      <div className="section-title">
        <h2>Coming next</h2>
        <span className="small muted">Arriving in the next milestones</span>
      </div>
      <div className="grid-3">
        {COMING_SOON.map((item) => (
          <div key={item.title} className="card coming-soon">
            <span className="feature__icon">
              <Icon name={item.icon} size={22} />
            </span>
            <h3>
              {item.title}
              <span className="badge badge--neutral">Coming soon</span>
            </h3>
            <p className="muted" style={{ margin: 0 }}>
              {item.text}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}
