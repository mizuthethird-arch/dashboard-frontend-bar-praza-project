import { useSyncExternalStore } from 'react'
import type { DataRouter } from 'react-router'
import { DISPLAY_ROUTE, LOGIN_ROUTE } from '../features/auth/routes'
import { ThemeToggle } from '../features/theme/ThemeToggle'

const SIDEBAR_PAGES = [
  '/dashboard',
  '/ajustes',
  '/contenido',
  '/clientes',
  '/compras',
  '/informes',
  '/inteligencia',
  '/stock',
]

function hasSidebar(path: string): boolean {
  return SIDEBAR_PAGES.some((page) => path === page || path.startsWith(`${page}/`))
}

// The login page and the pages with a sidebar carry their own toggle, and nobody touches the TV board; every other view gets this one.
export function FloatingThemeToggle({
  router,
}: {
  router: Pick<DataRouter, 'state' | 'subscribe'>
}) {
  const path = useSyncExternalStore(router.subscribe, () => router.state.location.pathname)
  if (path.endsWith(LOGIN_ROUTE) || path === DISPLAY_ROUTE || hasSidebar(path)) return null

  return (
    <div className="fixed right-4 bottom-4 z-[var(--z-raised)] flex">
      <ThemeToggle />
    </div>
  )
}
