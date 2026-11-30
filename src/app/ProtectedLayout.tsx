import { Outlet, useLocation } from 'react-router'

// Wraps every protected page. The guard has already asked the API that the visitor is
// signed in; there is no client-side timer, because the API ends the session.
// The key makes each page a fresh element, so the view-change motion plays on every page;
// the outer element clips the slide, so it never adds a sideways scroll.
export function ProtectedLayout() {
  const { pathname } = useLocation()
  return (
    <div className="overflow-x-clip">
      <div key={pathname} data-motion="enter">
        <Outlet />
      </div>
    </div>
  )
}
