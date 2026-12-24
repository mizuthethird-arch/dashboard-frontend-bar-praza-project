import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { watchErrors } from './shared/report-errors'
import { applyTheme, currentTheme, followSystemTheme } from './features/theme/theme-preference'

// Sets the theme before the first render, so React never mounts in the default day theme.
// An inline script in index.html would run sooner, but src/source.security.test.ts forbids it.
applyTheme(currentTheme())
// Follows the system for the whole session, not only while the login page is open.
followSystemTheme(applyTheme)

const report = watchErrors(window)

createRoot(document.getElementById('root')!, { onCaughtError: report }).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
