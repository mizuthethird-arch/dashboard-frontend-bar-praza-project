import { createBrowserRouter, Navigate, type RouteObject } from 'react-router'
import { LoginRoute } from '../features/auth/LoginRoute'
import { LOGIN_ROUTE } from '../features/auth/routes'
import { requireSession } from '../features/auth/session'
import { DashboardPage } from '../features/dashboard/DashboardPage'
import { ProtectedLayout } from './ProtectedLayout'

export const routes: RouteObject[] = [
  { index: true, element: <Navigate to={LOGIN_ROUTE} replace /> },
  { path: LOGIN_ROUTE, element: <LoginRoute /> },
  // The address the login used to have keeps working.
  { path: '/auth/login', element: <Navigate to={LOGIN_ROUTE} replace /> },
  // Every page behind the sign-in goes under this route: a new protected page is a new
  // child here, never a route of its own.
  {
    loader: requireSession,
    // The guard runs before the first paint: nothing is drawn while it decides.
    HydrateFallback: () => null,
    children: [{ path: '/dashboard', element: <DashboardPage /> }],
  },
  { path: '*', element: <Navigate to={LOGIN_ROUTE} replace /> },
]

// Vite serves the app under BASE_URL: "/" locally, "/<repo>/" on GitHub Pages.
const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/'

export const router = createBrowserRouter(routes, { basename })
