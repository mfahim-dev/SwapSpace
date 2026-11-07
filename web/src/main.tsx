import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Fonts are served from our own site (no Google request, works offline at the demo).
import '@fontsource-variable/geist'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource/instrument-serif/400-italic.css'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
