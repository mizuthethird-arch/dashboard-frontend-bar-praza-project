import { useContext } from 'react'
import { Outlet, useLoaderData, useLocation } from 'react-router'
import { DashboardServices } from '../features/dashboard/api/services'
import { canOpen } from '../features/dashboard/nav'
import { NoAccess } from '../features/dashboard/NoAccess'
import { InsideStaffFrame } from '../features/dashboard/staff-frame'
import { StaffFrame } from '../features/dashboard/StaffShell'
import { useCompactLayout } from '../features/dashboard/use-compact'
import { useLiveResource } from '../features/dashboard/use-live-resource'

/**
 * Holds the one menu of all staff pages, so a page change replaces only what is beside it.
 * The key makes each page a fresh element, so the view-change motion plays on every page.
 */
export function StaffLayout() {
  const { pathname } = useLocation()
  const { api } = useContext(DashboardServices)
  const compact = useCompactLayout()
  const me = useLiveResource(() => api.me())
  const guard = useLoaderData() as { allowed?: boolean } | undefined
  // The guard answers for the page the visitor arrived on; after that the visitor's permissions decide.
  const allowed = me.data ? canOpen(pathname, me.data.permissions) : guard?.allowed !== false

  return (
    <InsideStaffFrame value={true}>
      <StaffFrame current={pathname} me={me} compact={compact}>
        <div
          key={pathname}
          data-motion="enter"
          className="flex min-h-0 min-w-0 flex-1 flex-col md:grid md:grid-cols-[minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)]"
        >
          {allowed ? <Outlet /> : <NoAccess />}
        </div>
      </StaffFrame>
    </InsideStaffFrame>
  )
}
