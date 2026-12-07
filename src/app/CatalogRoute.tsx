import { useContext } from 'react'
import { CARTA_ROUTE } from '../features/auth/routes'
import { DashboardServices } from '../features/dashboard/api/services'
import { StaffShell } from '../features/dashboard/StaffShell'
import { useCompactLayout } from '../features/dashboard/use-compact'
import { useLiveResource } from '../features/dashboard/use-live-resource'
import { CatalogPage } from '../features/catalog/CatalogPage'

/** The carta page inside the dashboard frame: the sidebar, the page padding and the sign-out. */
export function CatalogRoute() {
  const { api } = useContext(DashboardServices)
  const compact = useCompactLayout()
  const me = useLiveResource(() => api.me())
  return (
    <StaffShell current={CARTA_ROUTE} me={me} compact={compact}>
      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-6 pb-10 md:px-8 md:pt-8">
        <CatalogPage />
      </main>
    </StaffShell>
  )
}
