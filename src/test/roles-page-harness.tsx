import { act, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { RolesPage } from '../features/dashboard/roles/RolesPage'
import { DashboardServices, type DashboardServicesValue } from '../features/dashboard/api/services'
import { createDashboardApi } from '../features/dashboard/api/client'
import { LOGIN_ROUTE, ROLES_ROUTE, TEAM_ROUTE } from '../features/auth/routes'

/** Mounts the roles page in a memory router, with the team and login pages beside it. */
export function renderRoles() {
  const services: DashboardServicesValue = {
    api: createDashboardApi('mock'),
    connect: () => () => {},
  }
  const router = createMemoryRouter(
    [
      {
        path: ROLES_ROUTE,
        element: (
          <DashboardServices.Provider value={services}>
            <RolesPage />
          </DashboardServices.Provider>
        ),
      },
      { path: TEAM_ROUTE, element: <p>Equipo page</p> },
      { path: LOGIN_ROUTE, element: <p>Login page</p> },
    ],
    { initialEntries: [ROLES_ROUTE] },
  )
  render(<RouterProvider router={router} />)
  return router
}

/** The table row of a permission, named by its label. */
export const permissionRow = (label: string) =>
  screen.getByText(label).closest('tr') as HTMLElement

/** Lets the pending requests finish, so the page has drawn their answers. */
export async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}
