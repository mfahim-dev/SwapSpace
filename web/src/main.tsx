import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Fonts are served from our own site (no Google request, works offline at the demo).
// Geist for everything, Geist Mono for micro labels, step numbers, the code field and <kbd>
// (DESIGN.md v3 §3). Variable fonts, so the 620 display weight works.
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import './index.css'
import App from './App.tsx'
import { startAnalytics } from './lib/analytics'
import { startErrorTracking } from './lib/errorTracking'

startErrorTracking() // first, so a crash while starting up is reported too
startAnalytics()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
