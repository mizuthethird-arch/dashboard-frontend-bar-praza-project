import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { registerServiceWorker } from './app/sw-register'
import { applyTheme, currentTheme, followSystemTheme } from './features/theme/theme-preference'

// Sets the theme before the first render, so React never mounts in the default day theme.
// An inline script in index.html would run sooner, but src/source.security.test.ts forbids it.
applyTheme(currentTheme())
// Follows the system for the whole session, not only while the login page is open.
followSystemTheme(applyTheme)
registerServiceWorker()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
