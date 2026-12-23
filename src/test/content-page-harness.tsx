import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { LOGIN_ROUTE } from '../features/auth/routes'
import { createDashboardApi } from '../features/dashboard/api/client'
import { DashboardServices } from '../features/dashboard/api/services'

/** Renders a content page with the mock staff API and a sign-in page to land on. */
export function openPage(page: ReactNode, permissions?: string[], search = '') {
  const base = createDashboardApi('mock')
  const api = permissions
    ? { ...base, me: async () => ({ ...(await base.me()), permissions }) }
    : base
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: (
          <DashboardServices.Provider value={{ api, connect: () => () => {} }}>
            {page}
          </DashboardServices.Provider>
        ),
      },
      { path: LOGIN_ROUTE, element: <p>Login page</p> },
    ],
    { initialEntries: [`/${search}`] },
  )
  render(<RouterProvider router={router} />)
  return userEvent.setup()
}
