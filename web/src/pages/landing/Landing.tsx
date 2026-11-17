import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { Link } from 'react-router'
import { loadExchangeOptions, statusLabel } from '../../api/exchanges'
import { loadListingMeta } from '../../api/listings'
import { StatusBadgeView, StepperView } from '../../components/exchanges/exchangeDisplay'
import { STEP_STATUSES, STEPS } from '../../components/exchanges/exchangeText'
import { Icon, type IconName } from '../../components/ui/Icon'
import { useDocumentTitle } from '../../lib/useDocumentTitle'
import { useLoader } from '../../lib/useLoader'
import { PHONE_QUERY, useMediaQuery } from '../../lib/useMediaQuery'

/* ------------------------------------------------------------------------------------- */
/* Landing (PUB-01), DESIGN.md v3 §11.1.                                                  */
/* Neutral canvas, very large type, the product itself as the picture. Motion is allowed   */
/* here only (§5.2): headline rise, stage entrance + status loop, pointer parallax,        */
/* statement words, reveals, the rail, tile loops. Everything is readable at rest, starts  */
/* from a visible state, and is off under reduced motion (§5.4).                           */
/* Sample data is always labelled as sample (fictional names from DESIGN.md §10).          */
/* ------------------------------------------------------------------------------------- */

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
const canHover = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(hover: hover)').matches)

// Runs `onChange(visible)` while the element enters / leaves the viewport. Without
// IntersectionObserver (old browsers, tests) nothing runs, and the page stays complete.
function useInView(ref: RefObject<Element | null>, onChange: (visible: boolean) => void, threshold = 0.25) {
  const callback = useRef(onChange)
  useEffect(() => {
    callback.current = onChange
  })
  useEffect(() => {
    const element = ref.current
    if (!element || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver((entries) => callback.current(entries[0]?.isIntersecting ?? false), {
      threshold,
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref, threshold])
}

// Runs `tick` every `ms` while `active`; never under reduced motion.
function useLoop(active: boolean, ms: number, tick: () => void) {
  const callback = useRef(tick)
  useEffect(() => {
    callback.current = tick
  })
  useEffect(() => {
    if (!active || prefersReducedMotion()) return
    const id = window.setInterval(() => callback.current(), ms)
    return () => window.clearInterval(id)
  }, [active, ms])
}

// Scroll-driven pieces, all on one requestAnimationFrame-throttled listener (§12): blocks
// rise into place, the statement's words light up, the rail fills and the steps switch on.
// Only classes and one custom property change, so React doesn't re-render while scrolling.
function useLandingScroll(root: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const page = root.current
    if (!page || prefersReducedMotion() || typeof IntersectionObserver === 'undefined') return

    page.classList.add('is-live')
    const reveal = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          entry.target.classList.add('in')
          reveal.unobserve(entry.target)
        }
      },
      { threshold: 0.14, rootMargin: '0px 0px -6% 0px' },
    )
    page.querySelectorAll('[data-reveal]').forEach((element) => reveal.observe(element))

    const statement = page.querySelector<HTMLElement>('.lp-statement__text')
    const words = Array.from(page.querySelectorAll<HTMLElement>('.lp-statement .w'))
    const steps = page.querySelector<HTMLElement>('.lp-steps')
    const stepItems = Array.from(page.querySelectorAll<HTMLElement>('.lp-step'))
    const rail = page.querySelector<HTMLElement>('.lp-rail__fill')
    const clamp = (value: number) => Math.max(0, Math.min(1, value))

    let frame = 0
    const update = () => {
      frame = 0
      const viewport = window.innerHeight
      if (statement) {
        const box = statement.getBoundingClientRect()
        const lit = Math.round(clamp((viewport * 0.86 - box.top) / (box.height + viewport * 0.36)) * words.length)
        words.forEach((word, index) => word.classList.toggle('on', index < lit))
      }
      if (steps) {
        const progress = clamp((viewport * 0.82 - steps.getBoundingClientRect().top) / (viewport * 0.5))
        rail?.style.setProperty('--p', progress.toFixed(3))
        stepItems.forEach((step, index) => step.classList.toggle('on', progress >= index / 4 + 0.06))
      }
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      reveal.disconnect()
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (frame) cancelAnimationFrame(frame)
      page.classList.remove('is-live')
    }
  }, [root])
}

export function Landing() {
  useDocumentTitle('')
  const page = useRef<HTMLDivElement>(null)
  useLandingScroll(page)
  // Public option endpoints: status labels and exchange modes come from the API; the
  // prototype's words are only the fallback while (or if) they load.
  const exchange = useLoader('exchange-options', loadExchangeOptions).state
  const listing = useLoader('listing-meta', loadListingMeta).state
  const exchangeOptions = exchange.status === 'ready' ? exchange.data : null
  const statusLabels = STEP_STATUSES.map((status, index) =>
    exchangeOptions ? statusLabel(exchangeOptions, status) : STEPS[index],
  )
  const modes = listing.status === 'ready' ? listing.data.options.exchangeModes : null

  return (
    <div className="landing" ref={page}>
      <Hero statusLabels={statusLabels} />
      <Statement />
      <WhatYouCanExchange modes={modes} />
      <HowItWorks statusLabels={statusLabels} />
      <Trust />
      <Closing />
    </div>
  )
}

/* ----------------------------------- Hero + stage ----------------------------------- */

const STAGE_STATES = [
  {
    who: 'Their move',
    title: 'Waiting for Ali to accept',
    meta: 'Request sent · Mon 16 Nov',
    icon: 'clock',
    button: '',
  },
  {
    who: 'Your move',
    title: 'Agree where and when to meet',
    meta: 'Library entrance · Wed 18 Nov, 10:00',
    icon: 'mapPin',
    button: 'Plan the meeting',
  },
  {
    who: 'Your move',
    title: 'Confirm when the session is done',
    meta: 'Meeting confirmed by both of you',
    icon: 'mapPin',
    button: 'Mark as completed',
  },
  {
    who: 'All done',
    title: 'Exchange completed',
    meta: 'Both of you confirmed · Wed 18 Nov',
    icon: 'checkCircle',
    button: '',
  },
] as const satisfies readonly { who: string; title: string; meta: string; icon: IconName; button: string }[]

function Hero({ statusLabels }: { statusLabels: string[] }) {
  return (
    <section className="lp-hero" aria-labelledby="hero-heading">
      <div className="lp-wrap lp-hero__copy">
        <p className="lp-chip">
          <span className="lp-chip__dots" aria-hidden="true" />
          Campus only · COMSATS Abbottabad
        </p>
        <h1 id="hero-heading" className="lp-hero__title">
          <span className="lp-line">
            <span>
              What you <span className="lp-need">need</span> is
            </span>
          </span>{' '}
          <span className="lp-line">
            <span>
              already <span className="lp-offer">on campus.</span>
            </span>
          </span>
        </h1>
        <p className="lp-lead">Books, calculators, notes and skills, exchanged between students. No money, ever.</p>
        {/* Everything past this page needs a campus account, so the actions are joining and
            learning more, never links that would bounce visitors to a login. */}
        <div className="lp-cta">
          <Link to="/signup" className="button button--lg">
            Join with campus email
            <Icon name="arrowRight" size={18} />
          </Link>
          <a href="#how" className="link-arrow">
            See how it works <Icon name="chevronRight" size={18} />
          </a>
        </div>
        <p className="lp-fine">
          Only @cuiatd.edu.pk emails can join. Already a member? <Link to="/login">Log in</Link>
        </p>
      </div>
      <div className="lp-wrap">
        <Stage statusLabels={statusLabels} />
      </div>
    </section>
  )
}

function Stage({ statusLabels }: { statusLabels: string[] }) {
  const stage = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState(1) // starts from Accepted, as in the prototype
  const [visible, setVisible] = useState(false)
  // 10%: on a laptop only the top of the stage shows on the first screen, and the loop must
  // already run there (at 25% it waited for a scroll and looked frozen).
  useInView(stage, setVisible, 0.1)
  useLoop(visible, 3000, () => setStep((current) => (current + 1) % STAGE_STATES.length))

  // Pointer parallax: the cards shift up to 14px with the pointer (hover devices only).
  useEffect(() => {
    const element = stage.current
    if (!element || prefersReducedMotion() || !canHover()) return
    let frame = 0
    const move = (event: PointerEvent) => {
      const box = element.getBoundingClientRect()
      const x = ((event.clientX - box.left) / box.width - 0.5) * 2
      const y = ((event.clientY - box.top) / box.height - 0.5) * 2
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        element.style.setProperty('--mx', x.toFixed(3))
        element.style.setProperty('--my', y.toFixed(3))
      })
    }
    const leave = () => {
      element.style.setProperty('--mx', '0')
      element.style.setProperty('--my', '0')
    }
    element.addEventListener('pointermove', move)
    element.addEventListener('pointerleave', leave)
    return () => {
      element.removeEventListener('pointermove', move)
      element.removeEventListener('pointerleave', leave)
      cancelAnimationFrame(frame)
    }
  }, [])

  const state = STAGE_STATES[step]!
  const status = STEP_STATUSES[step]!
  return (
    <div
      ref={stage}
      className="lp-stage"
      role="img"
      aria-label="Sample screen: a student's need, a matching listing from another student, and the exchange between them moving from Pending to Completed."
    >
      <span className="lp-glow lp-glow--need" aria-hidden="true" />
      <span className="lp-glow lp-glow--offer" aria-hidden="true" />
      <div className="lp-stage__grid" aria-hidden="true">
        <div className="lp-float lp-float--left">
          <div className="card lp-card lp-card--need">
            <span className="type-pill type-pill--need">
              <Icon name="search" size={14} />
              Need
            </span>
            <p className="lp-card__title">Help with SQL joins before the DB quiz</p>
            <p className="lp-card__meta">Looking for · Skill or help</p>
            <ul className="tag-list">
              <li className="tag">Skill exchange</li>
              <li className="tag">Free help</li>
            </ul>
            <p className="lp-owner">
              <span className="avatar avatar--sm">SK</span>Sara K. · Posted 13 Nov
            </p>
          </div>
        </div>

        <div className="lp-float lp-float--mid">
          <div className="card lp-card lp-card--exchange">
            <div className="lp-card__top">
              <span className="micro">Exchange</span>
              <StatusBadgeView status={status} label={statusLabels[step]!} />
            </div>
            <p className="lp-card__title lp-card__title--lg">SQL help for Python basics</p>
            <StepperView current={step} labels={statusLabels} label="Sample exchange progress" />
            <div className="lp-next" key={step}>
              <p className="lp-next__who">{state.who}</p>
              <p className="lp-next__title">{state.title}</p>
              <p className="lp-next__meta">
                <Icon name={state.icon} size={16} />
                {state.meta}
              </p>
              <span
                className="button button--sm lp-next__button"
                style={{ visibility: state.button ? 'visible' : 'hidden' }}
              >
                {state.button || 'Plan the meeting'}
                <Icon name="arrowRight" size={16} />
              </span>
            </div>
          </div>
        </div>

        <div className="lp-float lp-float--right">
          <div className="card lp-card lp-card--listing">
            <div className="listing-card__media listing-card__media--soft">
              <Icon name="lightbulb" size={44} />
            </div>
            <div className="lp-card__body">
              <div className="lp-card__tags">
                <span className="badge badge--offer">
                  <Icon name="swap" size={14} />
                  Mutual match
                </span>
                <span className="type-pill">Skill or help</span>
              </div>
              <p className="lp-card__title">SQL help: joins, GROUP BY and normalisation</p>
              <p className="lp-owner">
                <span className="avatar avatar--sm">AR</span>Ali R. · Posted 12 Nov
              </p>
            </div>
          </div>
        </div>
      </div>
      <p className="lp-stage__note" aria-hidden="true">
        Sample data, shown the way it looks in the app.
      </p>
    </div>
  )
}

/* ------------------------------------- Statement ------------------------------------- */

const STATEMENT_LEAD = 'A calculator in a drawer. Notes from last semester. Two free hours and a good grasp of Python.'
const STATEMENT_STRONG = 'Someone on campus needs exactly that.'

function Words({ text }: { text: string }) {
  return (
    <>
      {text.split(' ').map((word, index) => (
        <span key={index}>
          {index > 0 && ' '}
          <span className="w">{word}</span>
        </span>
      ))}
    </>
  )
}

function Statement() {
  return (
    <section className="lp-statement" aria-label="Why SwapSpace">
      <p className="lp-wrap lp-statement__text">
        <Words text={STATEMENT_LEAD} />{' '}
        <span className="lp-statement__strong">
          <Words text={STATEMENT_STRONG} />
        </span>
      </p>
    </section>
  )
}

/* ------------------------------- What you can exchange ------------------------------- */

const SAMPLE_ITEMS = [
  { title: 'Linear Algebra and Its Applications, 5th ed.', mode: 'Lend' },
  { title: 'Arduino Uno starter kit', mode: 'Swap' },
  { title: 'Casio fx-991ES Plus calculator', mode: 'Give away' },
]
const SKILLS = [
  ['Python basics', 'SQL joins', 'Calculus II', 'Design feedback', 'Git and GitHub'],
  ['Circuit analysis', 'Presentation practice', 'Data structures', 'Report writing'],
]
// The prototype's sentences: only used until GET /listing-options answers.
const FALLBACK_MODES = [
  { value: 'swap', label: 'Swap', description: 'Trade one item for another.' },
  { value: 'lend', label: 'Lend', description: 'Hand it over with a return date.' },
  { value: 'give_away', label: 'Give away', description: 'Pass it on for good.' },
  { value: 'skill_exchange', label: 'Skill exchange', description: 'Trade one skill for another.' },
  { value: 'free_help', label: 'Free help', description: 'Help out, nothing asked back.' },
]

type ModeOption = { value: string; label: string; description?: string | null }

function WhatYouCanExchange({ modes }: { modes: ModeOption[] | null }) {
  // Phones: the five tiles are one sideways-swipe row (CSS). A scrolling box must be
  // reachable by keyboard too, so there it's a focusable, named region.
  const phone = useMediaQuery(PHONE_QUERY)
  return (
    <section id="what" className="lp-section lp-section--alt" aria-labelledby="what-heading">
      <div className="lp-wrap">
        <div className="lp-section__head" data-reveal>
          <p className="lp-eyebrow">What you can exchange</p>
          <h2 id="what-heading" className="lp-h2">
            Things, notes and know-how.
          </h2>
          <p className="lp-lead">
            Post what you can offer. Post what you are looking for. SwapSpace shows you where the two meet.
          </p>
        </div>
        {phone && (
          <p className="lp-swipe-hint" aria-hidden="true">
            Swipe for more <Icon name="arrowRight" size={14} />
          </p>
        )}
        <div
          className="lp-bento"
          {...(phone ? { tabIndex: 0, role: 'region', 'aria-label': 'Examples of what you can exchange' } : {})}
        >
          <article className="lp-tile lp-tile--items" data-reveal>
            <div className="lp-tile__copy">
              <p className="lp-tile__eyebrow">Physical items</p>
              <h3>The textbook you finished is the one someone is hunting for.</h3>
            </div>
            <ul className="lp-items" aria-label="Sample listings">
              {SAMPLE_ITEMS.map((item) => (
                <li key={item.title} className="lp-item">
                  <div>
                    <span className="lp-item__icon" aria-hidden="true">
                      <Icon name="box" size={20} />
                    </span>
                    <p className="lp-item__title">{item.title}</p>
                  </div>
                  <span className="tag">{item.mode}</span>
                </li>
              ))}
            </ul>
          </article>

          <article className="lp-tile lp-tile--skills" data-reveal style={{ '--d': '90ms' } as CSSProperties}>
            <div className="lp-tile__copy">
              <p className="lp-tile__eyebrow">Skill or help</p>
              <h3>Teach what you are good at. Learn what you are not.</h3>
            </div>
            <div className="lp-marquee">
              {SKILLS.map((row, rowIndex) => (
                <ul
                  key={rowIndex}
                  className="lp-marquee__row"
                  aria-label={rowIndex === 0 ? 'Skills, for example' : undefined}
                >
                  {row.map((skill) => (
                    <li key={skill} className="lp-skill">
                      {skill}
                    </li>
                  ))}
                  {/* The copy that makes the loop seamless; hidden from screen readers. */}
                  {row.map((skill) => (
                    <li key={`${skill}-copy`} className="lp-skill" aria-hidden="true">
                      {skill}
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          </article>

          <article className="lp-tile lp-tile--notes" data-reveal>
            <div className="lp-tile__copy">
              <p className="lp-tile__eyebrow">Digital notes</p>
              <h3>Your own notes. Yours to share.</h3>
            </div>
            <div className="lp-rights">
              <p className="lp-rights__row">
                <span className="lp-check" aria-hidden="true">
                  <Icon name="check" size={14} />
                </span>
                <span>I made these notes and I have the right to share them.</span>
              </p>
              <p className="lp-cap">Original notes only. No pirated textbooks.</p>
            </div>
          </article>

          <ModesTile modes={modes ?? FALLBACK_MODES} />

          <article className="lp-tile lp-tile--why" data-reveal style={{ '--d': '180ms' } as CSSProperties}>
            <div className="lp-tile__copy">
              <p className="lp-tile__eyebrow">Suggestions</p>
              <h3>Suggestions that tell you why.</h3>
            </div>
            <div className="lp-why">
              <div className="lp-why__card">
                <p className="lp-why__reason">Matches your need for “Linear Algebra textbook for this semester”</p>
                <ul className="lp-why__chips" aria-label="Why it fits (sample)">
                  {['Same category', 'Type fits', 'Exchange mode fits'].map((reason) => (
                    <li key={reason} className="tag tag--fit tag--with-icon">
                      <Icon name="check" size={14} />
                      {reason}
                    </li>
                  ))}
                </ul>
              </div>
              <p className="lp-cap">No scores. Nothing is ever sent for you.</p>
            </div>
          </article>
        </div>
      </div>
    </section>
  )
}

// Five chips with a one-line meaning; they cycle every 2.2s while on screen, until the
// visitor picks one (then the choice stays).
function ModesTile({ modes }: { modes: ModeOption[] }) {
  const tile = useRef<HTMLElement>(null)
  const [picked, setPicked] = useState(0)
  const [touched, setTouched] = useState(false)
  const [visible, setVisible] = useState(false)
  useInView(tile, setVisible, 0.4)
  useLoop(visible && !touched, 2200, () => setPicked((current) => (current + 1) % modes.length))
  const current = modes[Math.min(picked, modes.length - 1)]

  return (
    <article ref={tile} className="lp-tile lp-tile--modes" data-reveal style={{ '--d': '90ms' } as CSSProperties}>
      <div className="lp-tile__copy">
        <p className="lp-tile__eyebrow">Exchange modes</p>
        <h3>Five ways to exchange.</h3>
      </div>
      <div className="lp-modes">
        <div className="lp-modes__row" role="group" aria-label="Exchange modes">
          {modes.map((mode, index) => (
            <button
              key={mode.value}
              type="button"
              className="lp-mode"
              aria-pressed={index === picked}
              onClick={() => {
                setTouched(true)
                setPicked(index)
              }}
            >
              {mode.label}
            </button>
          ))}
        </div>
        <p className="lp-modes__say" aria-live="polite">
          {current?.description}
        </p>
      </div>
    </article>
  )
}

/* ------------------------------------ How it works ----------------------------------- */

const HOW_STEPS: { title: string; text: string }[] = [
  { title: 'Send a request', text: 'Pick how you want to exchange and add a short note.' },
  {
    title: 'Plan the meeting',
    text: 'Choose a listed campus spot and a time. Share contact details only if you both want to.',
  },
  { title: 'Make the exchange', text: 'Meet, hand it over, or sit down for the session.' },
  { title: 'Both confirm', text: 'The exchange closes when both of you say it is done.' },
]

function HowItWorks({ statusLabels }: { statusLabels: string[] }) {
  return (
    <section id="how" className="lp-section lp-band" aria-labelledby="how-heading">
      <div className="lp-wrap">
        <div className="lp-section__head" data-reveal>
          <p className="lp-eyebrow">How an exchange works</p>
          <h2 id="how-heading" className="lp-h2">
            Four steps.
            <br />
            Every one visible.
          </h2>
          <p className="lp-lead">You always know where an exchange stands and whose move it is.</p>
        </div>
        <div className="lp-rail" aria-hidden="true">
          <i className="lp-rail__fill" />
        </div>
        <ol className="lp-steps">
          {HOW_STEPS.map((step, index) => (
            <li key={step.title} className="lp-step">
              <div className="lp-step__top">
                <span className="lp-step__number" aria-hidden="true">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <StatusBadgeView status={STEP_STATUSES[index]!} label={statusLabels[index]!} />
              </div>
              <div>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="lp-band__more" data-reveal>
          <Link to="/help">
            Read how an exchange works <Icon name="arrowRight" size={16} />
          </Link>
        </p>
      </div>
    </section>
  )
}

/* --------------------------------------- Trust --------------------------------------- */

const PROMISES: { icon: IconName; title: string; text: string }[] = [
  {
    icon: 'mail',
    title: 'Campus members only',
    text: 'You join with your university email. Posts are never open to the public internet.',
  },
  {
    icon: 'lock',
    title: 'Contacts stay hidden',
    text: 'Your contact details (WhatsApp, Instagram or your university email) appear only after a request is accepted, and only when you both choose to share.',
  },
  { icon: 'ban', title: 'No money, ever', text: 'No prices, no payments, no ads. Students helping students.' },
]

function Trust() {
  return (
    <section id="trust" className="lp-section" aria-labelledby="trust-heading">
      <div className="lp-wrap">
        <div className="lp-section__head lp-section__head--center" data-reveal>
          <p className="lp-eyebrow">Trust and safety</p>
          <h2 id="trust-heading" className="lp-h2">
            Private by default.
          </h2>
          <p className="lp-lead">
            Being a campus member is a signal, not a safety guarantee. So SwapSpace keeps you in control of what you
            share.
          </p>
        </div>
        <ul className="lp-promises">
          {PROMISES.map((promise, index) => (
            <li
              key={promise.title}
              className="lp-promise"
              data-reveal
              style={{ '--d': `${index * 90}ms` } as CSSProperties}
            >
              <span className="lp-promise__icon" aria-hidden="true">
                <Icon name={promise.icon} size={26} />
              </span>
              <div>
                <h3>{promise.title}</h3>
                <p>{promise.text}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="lp-safe" data-reveal>
          <Icon name="mapPin" size={18} />
          Meet at a listed campus spot, within campus hours.
        </p>
      </div>
    </section>
  )
}

/* -------------------------------------- Closing -------------------------------------- */

function Closing() {
  return (
    <section className="lp-closing" aria-labelledby="closing-heading">
      <div className="lp-wrap">
        <div className="lp-closing__panel" data-reveal>
          <span className="lp-glow lp-glow--need" aria-hidden="true" />
          <span className="lp-glow lp-glow--offer" aria-hidden="true" />
          <h2 id="closing-heading" className="lp-h2">
            Share what you <span className="lp-offer">know.</span>
            <br />
            Exchange what you <span className="lp-need">need.</span>
          </h2>
          <Link to="/signup" className="button button--lg button--on-dark">
            Join with campus email
            <Icon name="arrowRight" size={18} />
          </Link>
          <p className="lp-fine">No money, no ads. Campus email only.</p>
        </div>
      </div>
    </section>
  )
}
