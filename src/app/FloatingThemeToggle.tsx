import { useSyncExternalStore } from 'react'
import type { Router } from 'react-router'
import { LOGIN_ROUTE } from '../features/auth/routes'
import { ThemeToggle } from '../features/theme/ThemeToggle'

// The login page carries its own toggle inside the form column; every other view gets this one.
export function FloatingThemeToggle({ router }: { router: Pick<Router, 'state' | 'subscribe'> }) {
  const path = useSyncExternalStore(router.subscribe, () => router.state.location.pathname)
  if (path.endsWith(LOGIN_ROUTE)) return null

  return (
    <div className="fixed right-4 bottom-4 z-40 flex">
      <ThemeToggle />
    </div>
  )
}
