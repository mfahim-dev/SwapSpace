import type { ReactNode } from "react";
import { Icon } from "../components/ui/Icon";

// Split screen for sign up / log in: a brand panel on wide screens, the form on the right.
// On phones only the form shows, so nothing pushes it below the fold.
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth-layout">
      <aside className="auth-aside" aria-label="About SwapSpace">
        <h2>Your campus, swapping skills and resources.</h2>
        <p>
          Borrow the textbook, get help with Python, give away your old
          calculator. No money, ever.
        </p>
        <ul className="auth-aside__list">
          <li>
            <Icon name="shield" />
            <div>
              <strong>Campus members only</strong>
              <span>Every account is a verified university email.</span>
            </div>
          </li>
          <li>
            <Icon name="lock" />
            <div>
              <strong>Private by default</strong>
              <span>
                Your email and contact details are never shown publicly.
              </span>
            </div>
          </li>
          <li>
            <Icon name="swap" />
            <div>
              <strong>Clear exchanges</strong>
              <span>
                Every request shows its status, from pending to completed.
              </span>
            </div>
          </li>
        </ul>
      </aside>
      <div className="auth-main">
        <div className="auth-card">{children}</div>
      </div>
    </div>
  );
}
