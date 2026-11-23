import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/AuthContext'
import { emailName } from '../../lib/displayEmail'
import { missingForProfile } from '../../lib/profileComplete'
import { useWelcomeTourOpen } from '../../lib/welcomeTour'
import { Icon, type IconName } from '../ui/Icon'

// Welcome tour (user request 2026-11-16): a short, friendly walk through SwapSpace the first
// time someone signs in, and again from "Take the tour" in the account menu.
//
// - A native <dialog> (showModal): the page behind is inert, Tab stays inside, Esc closes.
// - Each step has a small picture built from the app's real pieces (pills, tags, the Post
//   button's look), so the tour teaches what the screens really look like. They are
//   decorative (aria-hidden); the words carry the meaning.
// - Back / Next, the ← and → keys, and "Skip" on every step. Closing in any way counts as seen.
// - Motion: a short fade between steps, off under reduced motion (CSS).

interface Step {
  icon: IconName
  title: (name: string) => string
  body: ReactNode
  art: ReactNode
}

const STEPS: Step[] = [
  {
    icon: 'swap',
    title: (name) => `Welcome to SwapSpace, ${name}`,
    body: (
      <>
        This is where students share what they have and ask for what they need: books, lab kits, notes, or an hour of
        help with Python. No money, ever. This tour takes about a minute.
      </>
    ),
    art: (
      <div className="tour-art__row">
        <span className="type-pill">
          <Icon name="tag" size={14} /> Offer
        </span>
        <Icon name="swap" size={28} className="tour-art__swap" />
        <span className="type-pill type-pill--need">
          <Icon name="search" size={14} /> Need
        </span>
      </div>
    ),
  },
  {
    icon: 'user',
    title: () => 'First, a little about you',
    body: (
      <>
        Add your name and your campus on your profile. You need both before you post or request anything, and they help
        people recognise who they are meeting. A photo is optional.
      </>
    ),
    art: (
      <div className="tour-art__person">
        <span className="tour-art__avatar">
          <Icon name="user" size={26} />
        </span>
        <span className="tour-art__lines">
          <span />
          <span />
        </span>
      </div>
    ),
  },
  {
    icon: 'plus',
    title: () => 'Got something? Need something?',
    body: (
      <>
        Press <strong>Post</strong> at the top of any page. Offer something you have as a <strong>listing</strong>, or
        ask for something you need as a <strong>need</strong>. You choose how it changes hands: swap, lend, give away or
        help.
      </>
    ),
    art: (
      <div className="tour-art__row">
        <span className="button button--sm tour-art__fake" aria-hidden="true">
          <Icon name="plus" size={18} /> Post
        </span>
      </div>
    ),
  },
  {
    icon: 'search',
    title: () => 'Find what you need',
    body: (
      <>
        <strong>Browse</strong> everything on campus by subject, type and when people are free. Post a need and{' '}
        <strong>Suggestions</strong> shows offers that fit it, with the reasons why. Nothing is ever sent for you.
      </>
    ),
    art: (
      <div className="tour-art__stack">
        <span className="tour-art__search">
          <Icon name="search" size={16} /> SQL, Arduino, notes…
        </span>
        <span className="badge badge--offer">
          <Icon name="lightbulb" size={14} /> Relevant suggestion
        </span>
      </div>
    ),
  },
  {
    icon: 'checkCircle',
    title: () => 'Request, meet, done',
    body: (
      <>
        Found it? Press <strong>Request exchange</strong>. Once the other student accepts, you agree on a campus spot
        and a time. Contact details are shared only if you both choose to, and both of you confirm at the end.
      </>
    ),
    art: (
      <ol className="tour-art__steps">
        {(['swap', 'check', 'mapPin', 'checkCircle'] as IconName[]).map((icon) => (
          <li key={icon}>
            <Icon name={icon} size={18} />
          </li>
        ))}
      </ol>
    ),
  },
  {
    icon: 'shield',
    title: () => 'Your move, and staying safe',
    body: (
      <>
        <strong>Exchanges</strong> always says whose move it is. Meet at a listed campus spot, check the item before you
        hand anything over, and report anything that feels wrong. Help is in the footer whenever you need it.
      </>
    ),
    art: (
      <div className="tour-art__row">
        <span className="badge badge--offer">
          <Icon name="arrowRight" size={14} /> Your move
        </span>
        <span className="badge badge--neutral">
          <Icon name="mapPin" size={14} /> Campus spot
        </span>
      </div>
    ),
  },
]

export function WelcomeTour() {
  const { session, account } = useAuth()
  // Not for an account waiting to be deleted: its only screen is "Keep my account".
  const ready = session.status === 'signedIn' && account.status === 'ready' && !account.profile?.deletion
  const [open, close] = useWelcomeTourOpen(ready ? session.userId : null)
  if (!ready || !open) return null
  const profile = account.profile
  const name = profile.displayName?.split(' ')[0] || emailName(profile.email)
  return <TourDialog name={name} profileMissing={missingForProfile(profile) !== null} onClose={close} />
}

function TourDialog({ name, profileMissing, onClose }: { name: string; profileMissing: boolean; onClose: () => void }) {
  const id = useId()
  const ref = useRef<HTMLDialogElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const [index, setIndex] = useState(0)
  const step = STEPS[index]!
  const last = index === STEPS.length - 1

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal?.()
    return () => dialog?.close?.()
  }, [])

  // Each new step: focus its title, so screen readers read the new step from the top.
  useEffect(() => {
    titleRef.current?.focus()
  }, [index])

  const go = (next: number) => setIndex(Math.max(0, Math.min(STEPS.length - 1, next)))
  function onKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    const target = event.target as HTMLElement
    if (target.closest('a, input, textarea')) return
    if (event.key === 'ArrowRight') go(index + 1)
    if (event.key === 'ArrowLeft') go(index - 1)
  }

  return (
    <dialog
      ref={ref}
      className="dialog welcome-tour"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-body`}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onKeyDown={onKeyDown}
    >
      <div className="welcome-tour__top">
        <p className="micro welcome-tour__count">
          {index + 1} of {STEPS.length}
        </p>
        <button type="button" className="link-button welcome-tour__skip" onClick={onClose}>
          {last ? 'Close' : 'Skip the tour'}
        </button>
      </div>

      {/* key: the step remounts, so the short fade plays on every step. */}
      <div key={index} className="welcome-tour__step">
        <div className="tour-art" aria-hidden="true">
          <span className="tour-art__icon">
            <Icon name={step.icon} size={22} />
          </span>
          {step.art}
        </div>
        <h2 id={`${id}-title`} ref={titleRef} tabIndex={-1} className="dialog__title welcome-tour__title">
          {step.title(name)}
        </h2>
        <p id={`${id}-body`} className="welcome-tour__body">
          {step.body}
        </p>
      </div>

      <ol className="welcome-tour__dots" aria-hidden="true">
        {STEPS.map((_, i) => (
          <li key={i} className={i === index ? 'is-current' : i < index ? 'is-done' : undefined} />
        ))}
      </ol>

      <div className="dialog__actions welcome-tour__actions">
        {index > 0 && (
          <button type="button" className="button button--secondary" onClick={() => go(index - 1)}>
            <Icon name="arrowLeft" size={18} /> Back
          </button>
        )}
        {!last ? (
          <button type="button" className="button" onClick={() => go(index + 1)}>
            Next <Icon name="arrowRight" size={18} />
          </button>
        ) : profileMissing ? (
          <Link to="/profile" className="button" onClick={onClose}>
            Set up my profile <Icon name="arrowRight" size={18} />
          </Link>
        ) : (
          <Link to="/listings" className="button" onClick={onClose}>
            Start browsing <Icon name="arrowRight" size={18} />
          </Link>
        )}
      </div>
    </dialog>
  )
}
