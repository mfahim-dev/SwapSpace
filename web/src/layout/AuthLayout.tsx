import type { ReactNode } from 'react'
import { BrandMark } from '../components/ui/BrandLogo'

// Sign up / log in / enter your code (DESIGN.md v3 AUTH-01, AUTH-02): one centred card on the
// plain background with the brand mark, the page title, the fields and one full-width
// primary button. The landing already explains SwapSpace, so nothing competes with the form.
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth-layout">
      <div className="auth-card">
        <span className="auth-card__mark">
          <BrandMark height={36} />
        </span>
        {children}
      </div>
    </div>
  )
}
