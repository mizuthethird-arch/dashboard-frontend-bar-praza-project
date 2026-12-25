import { useSyncExternalStore } from 'react'
import type { DataRouter } from 'react-router'
import {
  CONSOLE_ROUTE,
  GOOGLE_CALLBACK_ROUTE,
  KITCHEN_ROUTE,
  MAGIC_LINK_ROUTE,
  SHARED_LIST_ROUTE,
  SWITCH_ROUTE,
} from '../features/auth/routes'
import { ThemeToggle } from '../features/theme/ThemeToggle'

const PAGES: string[] = [
  CONSOLE_ROUTE,
  KITCHEN_ROUTE,
  SWITCH_ROUTE,
  SHARED_LIST_ROUTE,
  MAGIC_LINK_ROUTE,
  GOOGLE_CALLBACK_ROUTE,
]

/** The theme button of the pages without a sidebar or a sign-in panel to hold it. */
export function FloatingThemeToggle({
  router,
}: {
  router: Pick<DataRouter, 'state' | 'subscribe'>
}) {
  const path = useSyncExternalStore(router.subscribe, () => router.state.location.pathname)
  if (!PAGES.includes(path)) return null

  return (
    <div className="fixed right-4 bottom-4 z-[var(--z-raised)] flex">
      <ThemeToggle />
    </div>
  )
}
