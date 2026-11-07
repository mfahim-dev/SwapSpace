import { ApiStatus } from './components/ApiStatus'

// Temporary home page for M1. Real screens come from the Figma designs.
export default function App() {
  return (
    <>
      <a className="skip-link" href="#main">Skip to main content</a>
      <header className="site-header">
        <p className="logo">SwapSpace</p>
      </header>
      <main id="main" className="container">
        <h1>Share what you know. Exchange what you need.</h1>
        <p className="lead">
          A campus platform for students to offer and request books, notes, and skills.
        </p>
        <ApiStatus />
      </main>
    </>
  )
}
