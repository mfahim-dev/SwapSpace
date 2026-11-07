import { ApiStatus } from '../components/ApiStatus'
import { useDocumentTitle } from '../lib/useDocumentTitle'

export function StatusPage() {
  useDocumentTitle('System status')
  return (
    <div className="container page page--narrow">
      <h1>System status</h1>
      <p className="muted">Whether the website can reach the SwapSpace server, and the server its database.</p>
      <ApiStatus />
    </div>
  )
}
