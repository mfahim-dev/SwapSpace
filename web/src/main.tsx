import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Fonts are served from our own site (no Google request, works offline at the demo).
// Fraunces (headings, with optical sizes) + Atkinson Hyperlegible Next (body and UI): DESIGN.md §3.
import '@fontsource-variable/fraunces/opsz.css'
import '@fontsource-variable/atkinson-hyperlegible-next'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
