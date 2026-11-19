import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Icon } from '../components/ui/Icon'
import { reportCrash } from '../lib/errorTracking'

// If a page crashes while drawing, show a calm way out instead of a blank white page, and
// report it (scrubbed) to Sentry when that's switched on. Outside the router on purpose, so
// it still works if routing itself broke: plain links, full page loads.
// Our own boundary (React needs a class for this) so the Sentry SDK stays out of the main bundle.
export class CrashBoundary extends Component<{ children: ReactNode }, { crashed: boolean }> {
  state = { crashed: false }

  static getDerivedStateFromError(): { crashed: boolean } {
    return { crashed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    reportCrash(error, info.componentStack ?? undefined)
  }

  render(): ReactNode {
    return this.state.crashed ? <CrashScreen /> : this.props.children
  }
}

export function CrashScreen() {
  return (
    <div className="state-screen">
      <div className="state-screen__inner" role="alert">
        <span className="icon-circle icon-circle--danger">
          <Icon name="alert" size={28} />
        </span>
        <h1>Something went wrong on this page</h1>
        <p>Nothing you saved is lost. Reloading usually fixes it. If it keeps happening, we've been told about it.</p>
        <div className="state-screen__actions">
          <button type="button" className="button" onClick={() => window.location.reload()}>
            <Icon name="refresh" size={18} />
            Reload the page
          </button>
          <a className="button button--secondary" href="/">
            Go to Home
          </a>
        </div>
      </div>
    </div>
  )
}
