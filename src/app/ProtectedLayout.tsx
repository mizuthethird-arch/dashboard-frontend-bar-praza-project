import { Outlet, useLoaderData, useLocation } from 'react-router'
import { NoAccess } from '../features/dashboard/NoAccess'

// Wraps every protected page. The guard has already asked the API that the visitor is
// signed in and may open the page; there is no client-side timer, because the API ends the session.
// The key makes each page a fresh element, so the view-change motion plays on every page;
// the outer element clips the slide, so it never adds a sideways scroll.
export function ProtectedLayout() {
  const { pathname } = useLocation()
  const guard = useLoaderData() as { allowed?: boolean } | undefined
  return (
    <div className="overflow-x-clip">
      <div key={pathname} data-motion="enter">
        {guard?.allowed === false ? <NoAccess /> : <Outlet />}
      </div>
    </div>
  )
}
