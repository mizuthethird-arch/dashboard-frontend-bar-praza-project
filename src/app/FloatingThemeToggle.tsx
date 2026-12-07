import { useSyncExternalStore } from 'react'
import type { DataRouter } from 'react-router'
import { LOGIN_ROUTE } from '../features/auth/routes'
import { ThemeToggle } from '../features/theme/ThemeToggle'

// The login page carries its own toggle inside the form column; every other view gets this one.
export function FloatingThemeToggle({
  router,
}: {
  router: Pick<DataRouter, 'state' | 'subscribe'>
}) {
  const path = useSyncExternalStore(router.subscribe, () => router.state.location.pathname)
  if (path.endsWith(LOGIN_ROUTE)) return null

  return (
    <div className="fixed right-4 bottom-4 z-[var(--z-raised)] flex">
      <ThemeToggle />
    </div>
  )
}
