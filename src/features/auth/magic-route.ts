import { CONSOLE_ROUTE, DASHBOARD_ROUTE } from './routes'

// The token is in the fragment of the address: #token=…. It is read once, and the address is
// cleaned at once, before anything else runs, so the token never sits in the address bar,
// the history or a reload. The loader runs once per navigation, which keeps React's double
// effect in development from reading an already-cleaned address.
export function takeMagicToken(): string | null {
  const match = window.location.hash.match(/^#token=([^&]+)$/)
  window.history.replaceState(null, '', window.location.pathname + window.location.search)
  return match ? decodeURIComponent(match[1]) : null
}

export function magicLinkLoader() {
  return { token: takeMagicToken() }
}

// Where a role lands once the link is good. The blueprint names the roles by key: owner
// (Encargado) goes to the dashboard; kitchen (Cocina) and floor (Sala y barra) to the console.
// Any other role has no panel, so it is refused rather than guessed at.
export function homeFor(role: string): string | undefined {
  if (role === 'owner') return DASHBOARD_ROUTE
  if (role === 'kitchen' || role === 'floor') return CONSOLE_ROUTE
  return undefined
}

// An iPhone or iPad page that is not the installed app. Links open in Safari, and the installed
// app keeps its own storage, so the sign-in made here does not reach it.
export function isIosBrowser(): boolean {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent)
  const standalone =
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches) ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  return ios && !standalone
}
