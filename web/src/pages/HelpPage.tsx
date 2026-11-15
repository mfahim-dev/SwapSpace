import { Link } from 'react-router'
import { loadExchangeOptions, statusLabel, type ExchangeOptions } from '../api/exchanges'
import { useAuth } from '../auth/AuthContext'
import { ExchangeStatusBadge, StepperView } from '../components/exchanges/exchangeDisplay'
import { Icon } from '../components/ui/Icon'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { useLoader } from '../lib/useLoader'

// HELP-01 "How an exchange works" (DESIGN.md §7.13, §9). Plain text with the site's real
// Stepper and status badges; the sample is labelled as a sample. Open to everyone. Labels
// and limits (hours, how long contacts stay visible) come from GET /exchange-options; if
// that fails the page still reads fine without them.
export function HelpPage() {
  useDocumentTitle('How an exchange works')
  const { session } = useAuth()
  const { state } = useLoader('exchange-options', loadExchangeOptions)
  const options = state.status === 'ready' ? state.data : null
  const meeting = options?.limits.meeting
  const contactDays = options?.limits.contactVisibleDaysAfterCompletion

  return (
    <div className="container page page--narrow help-page">
      <div className="page-header">
        <h1>How an exchange works</h1>
        <p>
          Every exchange on SwapSpace follows the same steps, and you can both always see where it is. No money is
          involved, ever.
        </p>
      </div>

      <figure className="help-sample card">
        <StepperView
          current={1}
          label="Sample exchange progress"
          labels={
            options
              ? ['pending', 'accepted', 'in_progress', 'completed'].map((s) => statusLabel(options, s))
              : undefined
          }
        />
        <figcaption className="small muted">
          Sample: an accepted request, waiting for the two of you to agree where and when to meet.
        </figcaption>
      </figure>

      <section aria-labelledby="steps-heading">
        <h2 id="steps-heading">The steps</h2>
        <ol className="help-steps">
          <li>
            <h3>
              Request <Status options={options} status="pending" />
            </h3>
            <p>
              Find a listing and press <strong>Request exchange</strong>. Choose how you'd like to exchange (for example
              lend or swap) and write a short note. Your name and note are all the owner sees. While it's pending you
              can withdraw it.
            </p>
          </li>
          <li>
            <h3>
              The owner answers <Status options={options} status="accepted" />{' '}
              <Status options={options} status="rejected" />
            </h3>
            <p>Only the owner can accept or decline. A decline may include a reason.</p>
          </li>
          <li>
            <h3>Agree where and when</h3>
            <p>
              One of you suggests a campus spot and a time; the other confirms it. Skill sessions can also be online,
              arranged between you.
            </p>
          </li>
          <li>
            <h3>
              Meet and hand over <Status options={options} status="in_progress" />
            </h3>
            <p>After you meet, either of you marks it as handed over.</p>
          </li>
          <li>
            <h3>
              Both confirm <Status options={options} status="completed" />
            </h3>
            <p>
              It's complete once you've both confirmed it's done. For a give-away, the person receiving it confirms
              alone.
            </p>
          </li>
        </ol>
      </section>

      <section aria-labelledby="contacts-heading">
        <h2 id="contacts-heading">When contact details are shared</h2>
        <ul className="help-list">
          <li>Nothing is shared when you send or accept a request.</li>
          <li>
            After acceptance, each of you can choose to share WhatsApp, Instagram or your university email for this
            exchange.
          </li>
          <li>You only see the other person's details once you've both shared, so nobody shares alone.</li>
          <li>
            They stay visible while the exchange is open
            {contactDays !== undefined && <> and for {contactDays} days after it completes</>}. If it's cancelled,
            they're removed for both of you.
          </li>
        </ul>
      </section>

      <section aria-labelledby="safety-heading">
        <h2 id="safety-heading">Meeting safely</h2>
        <ul className="help-list">
          <li>
            Meet at a listed campus spot
            {meeting && (
              <>
                , between {meeting.earliestStart} and {meeting.latestStart} campus time
              </>
            )}
            .
          </li>
          <li>Check the item before anything changes hands.</li>
          <li>SwapSpace has no payments. Never send money.</li>
          <li>Being a campus member is a signal, not a safety guarantee. Use your own judgement.</li>
        </ul>
      </section>

      <section aria-labelledby="change-heading">
        <h2 id="change-heading">Changing your mind</h2>
        <ul className="help-list">
          <li>While a request is pending, the student who sent it can withdraw it.</li>
          <li>
            Once it's accepted, either of you can cancel before the handover, choosing a reason the other person sees.
          </li>
          <li>Declined and cancelled exchanges end there. You can always send a new request.</li>
        </ul>
      </section>

      <section aria-labelledby="report-heading">
        <h2 id="report-heading">How to report</h2>
        <ul className="help-list">
          <li>
            Something breaks the rules, like spam, asking for money, pirated material or harassment? Use{' '}
            <strong>Report listing</strong> or <strong>Report need</strong> on its page. To report a person you're
            exchanging with, use <strong>Report</strong> with their name on the exchange page.
          </li>
          <li>Choose a reason and, if you like, add a few words. For "Other", the details are required.</li>
          <li>
            Moderators review every report. The person isn't told about it and never learns who reported them. We don't
            send updates about reports yet.
          </li>
          <li>
            Don't go ahead with an exchange that feels wrong: decline, withdraw or cancel it. SwapSpace isn't for
            emergencies. If you feel unsafe, leave and ask campus staff for help.
          </li>
        </ul>
      </section>

      <p className="help-page__next">
        {session.status === 'signedIn' ? (
          <Link to="/listings" className="button">
            Browse listings <Icon name="arrowRight" size={18} />
          </Link>
        ) : (
          <Link to="/signup" className="button">
            Join with campus email <Icon name="arrowRight" size={18} />
          </Link>
        )}
      </p>
    </div>
  )
}

// The real status badge when the labels have loaded; nothing otherwise (the text still reads).
function Status({ options, status }: { options: ExchangeOptions | null; status: string }) {
  return options ? <ExchangeStatusBadge status={status} options={options} /> : null
}
