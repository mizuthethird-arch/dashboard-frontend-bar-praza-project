import { createBrowserRouter, Navigate, type RouteObject } from 'react-router'
import { LoginRoute } from '../features/auth/LoginRoute'
import { DashboardPage } from '../features/dashboard/DashboardPage'

export const routes: RouteObject[] = [
  { index: true, element: <Navigate to="/auth/login" replace /> },
  { path: '/auth/login', element: <LoginRoute /> },
  { path: '/dashboard', element: <DashboardPage /> },
  { path: '*', element: <Navigate to="/auth/login" replace /> },
]

// Vite serves the app under BASE_URL: "/" locally, "/<repo>/" on GitHub Pages.
const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/'

export const router = createBrowserRouter(routes, { basename })
