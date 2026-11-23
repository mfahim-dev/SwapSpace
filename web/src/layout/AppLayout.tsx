import { useEffect, useRef } from 'react'
import { Outlet, useLocation } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { SiteFooter } from './SiteFooter'
import { SiteHeader } from './SiteHeader'
import { TabBar } from './TabBar'
import { PHONE_QUERY, useMediaQuery } from '../lib/useMediaQuery'
import { WelcomeTour } from '../components/tour/WelcomeTour'

// Header + page + footer. On every page change, keyboard and screen-reader focus moves
// to the start of the new content (otherwise it stays on the link that was clicked,
// and a screen-reader user wouldn't know the page changed).
const prefersReducedMotion = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

export function AppLayout() {
  const { pathname, hash } = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const firstRender = useRef(true)
  const { session } = useAuth()

  // Signed-in screens sit on the alternate background with cards on surface; the landing,
  // auth pages and Help stay on the plain background (DESIGN.md v3 §4.4).
  const appSurface = session.status === 'signedIn' && !pathname.startsWith('/help') && !pathname.startsWith('/privacy')
  useEffect(() => {
    document.body.classList.toggle('app-surface', appSurface)
    return () => document.body.classList.remove('app-surface')
  }, [appSurface])

  // Phones, signed in: the main links are a bar at the bottom (TabBar). The body class keeps
  // room for it, so it never covers the end of the page.
  const phone = useMediaQuery(PHONE_QUERY)
  const tabBar = phone && session.status === 'signedIn'
  useEffect(() => {
    document.body.classList.toggle('has-tab-bar', tabBar)
    return () => document.body.classList.remove('has-tab-bar')
  }, [tabBar])

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    mainRef.current?.focus()
    // A new page starts at the top at once (smooth scrolling is only for in-page links).
    window.scrollTo?.({ top: 0, left: 0, behavior: 'instant' })
  }, [pathname])

  // Links to a section ("/help#report-heading", "/#trust") scroll to it once it's on screen,
  // also when only the hash changed (the footer's "How it works" while on the landing page).
  useEffect(() => {
    if (!hash) return
    const frame = requestAnimationFrame(() => {
      document
        .getElementById(decodeURIComponent(hash.slice(1)))
        ?.scrollIntoView?.({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
    })
    return () => cancelAnimationFrame(frame)
  }, [pathname, hash])

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      <SiteHeader />
      <main id="main" className="site-main" tabIndex={-1} ref={mainRef} style={{ outline: 'none' }}>
        <Outlet />
      </main>
      <SiteFooter />
      {/* After the page and footer in reading order, like the end of a phone app's screen. */}
      {tabBar && <TabBar />}
      {/* First sign-in (and "Take the tour" in the account menu). */}
      <WelcomeTour />
    </>
  )
}
