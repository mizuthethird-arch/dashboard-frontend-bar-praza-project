import { CONSOLE_ROUTE, DASHBOARD_ROUTE } from './routes'

// The token is in the fragment of the address: #token=…. It is read once, and the address is
// cleaned at once, before anything else runs, so the token never sits in the address bar,
// the history or a reload. The loader runs once per navigation, which keeps React's double
// effect in development from reading an already-cleaned address.
export function takeMagicToken(): string | null {
  const match = window.location.hash.match(/^#token=([^&]+)$/)
  window.history.replaceState(null, '', window.location.pathname + window.location.search)
  return match ? decodeFragment(match[1]) : null
}

function decodeFragment(raw: string): string | null {
  try {
    return decodeURIComponent(raw)
  } catch {
    return null
  }
}

export function magicLinkLoader() {
  return { token: takeMagicToken() }
}

// Where a signed-in visitor lands. The API has already decided panel access: a visitor without it
// gets 403 and never reaches this. Kitchen (Cocina) and floor (Sala y barra) go to the console;
// everyone else goes to the dashboard.
export function homeFor(role: string): string {
  if (role === 'kitchen' || role === 'floor') return CONSOLE_ROUTE
  return DASHBOARD_ROUTE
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
