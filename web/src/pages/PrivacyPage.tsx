import { Link } from 'react-router'
import { getAuthConfig } from '../api/authConfig'
import { loadExchangeOptions } from '../api/exchanges'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { useLoader } from '../lib/useLoader'

// PRIV-01 "Privacy": what SwapSpace keeps, who can see it, and what students can change, in
// plain words. Open to everyone (linked from the footer and the sign-up form). Every promise
// here must match what the API really does; change this page whenever that changes.
// The support address and the contact-days number come from the API; the page reads fine
// without them.
export const PRIVACY_UPDATED = '23 November 2026'

export function PrivacyPage() {
  useDocumentTitle('Privacy')
  const config = useLoader('auth-config', getAuthConfig)
  const options = useLoader('exchange-options', loadExchangeOptions)
  const supportEmail = config.state.status === 'ready' ? config.state.data.supportEmail : null
  const contactDays =
    options.state.status === 'ready' ? options.state.data.limits.contactVisibleDaysAfterCompletion : undefined
  const support = supportEmail ? <a href={`mailto:${supportEmail}`}>{supportEmail}</a> : 'a SwapSpace admin'

  return (
    <div className="container page page--narrow help-page privacy-page">
      <div className="page-header">
        <h1>Privacy</h1>
        <p>What SwapSpace keeps about you, who can see it, and what you can change.</p>
        <p className="small muted">Last updated {PRIVACY_UPDATED}</p>
      </div>

      <section className="card privacy-summary" aria-labelledby="short-heading">
        <h2 id="short-heading">The short version</h2>
        <ul className="help-list">
          <li>We never see your password.</li>
          <li>Other students only see what you choose to show, and never your email.</li>
          <li>Contact details are shown only when both of you share them, and are deleted after the exchange ends.</li>
          <li>No ads, no selling your data, no tracking cookies, no location tracking.</li>
          <li>Nothing you post is public: only signed-in COMSATS Abbottabad students can browse.</li>
        </ul>
      </section>

      <section aria-labelledby="who-heading">
        <h2 id="who-heading">Who runs SwapSpace</h2>
        <p className="privacy-text">
          SwapSpace is an independent project run by a COMSATS Abbottabad student. It isn't an official university
          service, and the university doesn't get your data. Questions or requests: {support}.
        </p>
      </section>

      <section aria-labelledby="keep-heading">
        <h2 id="keep-heading">What we keep</h2>
        <ul className="help-list">
          <li>
            <strong>Your account:</strong> your university email (it includes your registration number). Your password
            is handled by our sign-in service and stored only in scrambled form, so nobody at SwapSpace can see it.
          </li>
          <li>
            <strong>Your profile:</strong> your display name and campus. Only if you add them: a headline, programme,
            semester, languages, gender and a photo.
          </li>
          <li>
            <strong>What you post:</strong> your offers and needs, with the times you're usually free.
          </li>
          <li>
            <strong>Your exchanges:</strong> requests, the notes you write, meeting plans and each step of the exchange.
          </li>
          <li>
            <strong>Contact details</strong> (WhatsApp, Instagram or your university email), only if you share them in
            an exchange. If you save them to your profile, they only fill in that form for you; nobody else sees them
            there.
          </li>
          <li>
            <strong>Reports</strong> you send, and what moderators decided.
          </li>
        </ul>
      </section>

      <section aria-labelledby="see-heading">
        <h2 id="see-heading">Who can see what</h2>
        <ul className="help-list">
          <li>
            <strong>Other students</strong> see your display name, campus and posts, and the profile details and photo
            you set to “Everyone”.
          </li>
          <li>
            <strong>Your exchange partners</strong> also see what you set to “Partners”, and your contact details once
            you've both shared yours.
          </li>
          <li>
            <strong>Moderators and admins</strong> see what they need to handle reports and keep SwapSpace safe, such as
            a reported post or the exchange behind a report. They never see details you set to “Only me”. Every action
            they take is written to a log that can't be changed or deleted.
          </li>
          <li>
            <strong>Nobody</strong> is ever told who reported them.
          </li>
          <li>
            The person who runs SwapSpace can reach the database to keep the site working. We only look at personal data
            when we have to, for example to fix a problem or answer your request.
          </li>
        </ul>
      </section>

      <section aria-labelledby="services-heading">
        <h2 id="services-heading">Services that handle your data</h2>
        <p className="privacy-text">Each one only gets what it needs for its job.</p>
        <ul className="help-list">
          <li>
            <strong>Supabase</strong> (Singapore): the database, sign-in and profile photos.
          </li>
          <li>
            <strong>Render</strong> (Singapore): runs the SwapSpace server.
          </li>
          <li>
            <strong>Vercel</strong>: delivers the website's pages.
          </li>
          <li>
            <strong>Brevo</strong>: delivers SwapSpace's emails.
          </li>
          <li>
            <strong>Cloudflare</strong>: the bot check on sign-up and log-in, and visit counts without cookies.
          </li>
          <li>
            <strong>Sentry</strong>: crash reports, with names, emails and other personal details removed first.
          </li>
          <li>
            <strong>Google Forms</strong>: the anonymous feedback form.
          </li>
        </ul>
      </section>

      <section aria-labelledby="keep-long-heading">
        <h2 id="keep-long-heading">How long we keep it</h2>
        <ul className="help-list">
          <li>
            Shared contact details are deleted when an exchange is cancelled or declined
            {contactDays !== undefined ? (
              <>, and {contactDays} days after it's completed</>
            ) : (
              <>, and soon after it's completed</>
            )}
            .
          </li>
          <li>Your photo is deleted as soon as you remove it.</li>
          <li>
            Everything else stays while you have an account, so you and your exchange partners can see your history.
          </li>
          <li>
            If you delete your account, you have 7 days to change your mind. After that your email, name, profile
            details, photo, contact details and posts are deleted for good, and so is your sign-in. Exchanges you were
            part of stay in the other student's history as “Deleted student”, and reports and moderators' records stay
            without your details.
          </li>
          <li>Our hosting services keep technical logs (such as IP addresses) to protect the site.</li>
        </ul>
      </section>

      <section aria-labelledby="choices-heading">
        <h2 id="choices-heading">Your choices</h2>
        <ul className="help-list">
          <li>
            Change or hide any profile detail, choose who sees your photo, or remove it, on your{' '}
            <Link to="/profile">profile</Link>.
          </li>
          <li>Stop sharing your contact details while an exchange is still open.</li>
          <li>Turn exchange emails off on your profile.</li>
          <li>Archive or close your posts, and withdraw or cancel requests.</li>
          <li>
            Delete your account from your <Link to="/profile">profile</Link> (Account → Delete account). We email you a
            code, ask for your password, and give you 7 days to change your mind.
          </li>
          <li>To ask what we keep about you, write to {support} from your university email.</li>
        </ul>
      </section>

      <section aria-labelledby="browser-heading">
        <h2 id="browser-heading">Your browser</h2>
        <p className="privacy-text">
          SwapSpace keeps your sign-in and a few settings (like light or dark theme) in your browser. If you untick
          “Keep me signed in”, you're signed out when you close the browser, which is best on shared lab computers. We
          don't use advertising or tracking cookies.
        </p>
      </section>

      <section aria-labelledby="changes-heading">
        <h2 id="changes-heading">Changes</h2>
        <p className="privacy-text">
          If how we handle your data changes, we'll update this page and the date at the top. See also{' '}
          <Link to="/help#safety-heading">Meeting safely</Link> and <Link to="/help#report-heading">How to report</Link>
          .
        </p>
      </section>
    </div>
  )
}
