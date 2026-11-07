import { Link } from 'react-router'
import type { MyProfile } from '../api/me'
import { useAuth } from '../auth/AuthContext'
import { RequireSignedIn } from '../auth/RequireSignedIn'
import { LoadingScreen } from '../components/ui/Feedback'
import { Icon, type IconName } from '../components/ui/Icon'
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

interface PreviewItem {
  icon: IconName
  tone: 'indigo' | 'teal' | 'amber'
  title: string
  meta: string
  status: { label: string; tone: 'warning' | 'info' | 'success' }
}

// Illustration only (fictional examples), hidden from screen readers.
const PREVIEW: PreviewItem[] = [
  { icon: 'book', tone: 'indigo', title: 'Database Systems textbook', meta: 'Lend · 2 weeks', status: { label: 'Pending', tone: 'warning' } },
  { icon: 'code', tone: 'teal', title: 'Python debugging help', meta: 'Skill exchange', status: { label: 'Accepted', tone: 'info' } },
  { icon: 'calculator', tone: 'amber', title: 'Scientific calculator', meta: 'Give away', status: { label: 'Completed', tone: 'success' } },
]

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

function Landing() {
  useDocumentTitle('')
  return (
    <>
      <section className="hero" aria-labelledby="hero-heading">
        <div className="container hero__inner">
          <div>
            <p className="eyebrow">
              <Icon name="sparkles" size={16} />
              For students, by students
            </p>
            <h1 id="hero-heading">
              Share what you know. <span className="accent">Exchange what you need.</span>
            </h1>
            <p className="hero__lead">
              SwapSpace connects students who have something to offer (a textbook, a calculator, an hour of Python
              help) with students who need it.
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
            <p className="hero__note">Free for everyone with a university email.</p>
          </div>

          <div className="preview-stack" aria-hidden="true">
            {PREVIEW.map((item) => (
              <div className="preview-card" key={item.title}>
                <span className={`preview-card__icon preview-card__icon--${item.tone}`}>
                  <Icon name={item.icon} size={22} />
                </span>
                <div className="preview-card__body">
                  <p className="preview-card__title">{item.title}</p>
                  <p className="preview-card__meta">{item.meta}</p>
                </div>
                <span className={`badge badge--${item.status.tone}`}>{item.status.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="how-heading">
        <div className="container">
          <div className="section__header">
            <h2 id="how-heading">How it works</h2>
            <p>Three steps from "I need this" to "thanks, got it".</p>
          </div>
          <ol className="grid-3" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {STEPS.map((step, index) => (
              <li key={step.title} className="card feature">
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

      <section className="section section--alt" aria-labelledby="trust-heading">
        <div className="container">
          <div className="section__header">
            <h2 id="trust-heading">Built on trust</h2>
            <p>A safe, simple place to help each other out.</p>
          </div>
          <div className="grid-3">
            {PROMISES.map((promise) => (
              <div key={promise.title} className="feature">
                <span className="feature__icon">
                  <Icon name={promise.icon} size={24} />
                </span>
                <h3>{promise.title}</h3>
                <p>{promise.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="cta-band">
            <h2>Ready to swap?</h2>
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
  { icon: 'book', title: 'Offers and needs', text: 'Post books, notes and skills you can share, or ask for what you need.' },
  { icon: 'sparkles', title: 'Suggestions', text: 'See listings that fit your needs, with the reason for each match.' },
  { icon: 'swap', title: 'Exchanges', text: 'Send proposals and follow each one from pending to completed.' },
]

function Dashboard({ profile }: { profile: MyProfile }) {
  useDocumentTitle('Home')
  const name = profile.displayName ?? profile.email.split('@')[0]

  return (
    <div className="container page">
      <div className="welcome">
        <span className="avatar avatar--lg" aria-hidden="true">
          {initials(profile.displayName, profile.email)}
        </span>
        <div>
          <h1>Welcome, {name}</h1>
          <p>Signed in as {profile.email}</p>
        </div>
      </div>

      {!profile.displayName && (
        <section className="card setup-card" aria-labelledby="setup-heading">
          <div>
            <h2 id="setup-heading">Finish setting up your profile</h2>
            <p>Add a display name so other students know who they're exchanging with.</p>
          </div>
          <Link to="/profile" className="button">
            Set up profile
            <Icon name="arrowRight" size={18} />
          </Link>
        </section>
      )}

      <h2 className="visually-hidden">Coming next</h2>
      <div className="grid-3">
        {COMING_SOON.map((item) => (
          <div key={item.title} className="card coming-soon">
            <span className="feature__icon">
              <Icon name={item.icon} size={24} />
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
