import { createBrowserRouter, Navigate, type RouteObject } from 'react-router'
import { LoginPage } from '../features/auth/LoginPage'

export const routes: RouteObject[] = [
  { index: true, element: <Navigate to="/auth/login" replace /> },
  { path: '/auth/login', element: <LoginPage /> },
  { path: '*', element: <Navigate to="/auth/login" replace /> },
]

// Vite serves the app under BASE_URL: "/" locally, "/<repo>/" on GitHub Pages.
const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/'

export const router = createBrowserRouter(routes, { basename })
