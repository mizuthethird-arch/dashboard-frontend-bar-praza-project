import { act, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { TeamPage } from '../features/dashboard/team/TeamPage'
import { DashboardServices, type DashboardServicesValue } from '../features/dashboard/api/services'
import { createDashboardApi } from '../features/dashboard/api/client'
import { DEVICES_ROUTE, LOGIN_ROUTE, TEAM_ROUTE } from '../features/auth/routes'
import { FLOOR_ROLE_ID, KITCHEN_ROLE_ID, type StaffRow } from './team-api'

// The people the team page tests share. Each id is a fixed uuid, as the API would send it.
export const ANTIA_ID = '6f1c2b1e-8d4a-4c3b-9e2f-1a2b3c4d5e6f'
export const IAGO_ID = '0b9d6f3a-2c1e-4f5a-8b7c-9d0e1f2a3b4c'
export const NOA_ID = '3c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f'

export const ANTIA: StaffRow = {
  id: ANTIA_ID,
  display_name: 'Antía Varela',
  email: 'antia@correo.example',
  role: { id: FLOOR_ROLE_ID, key: 'floor', name: 'Sala y barra' },
  is_active: true,
  has_pin: true,
  pin_locked: true,
  last_access_at: null,
}

export const IAGO: StaffRow = {
  id: IAGO_ID,
  display_name: 'Iago Lema',
  email: 'iago@correo.example',
  role: { id: KITCHEN_ROLE_ID, key: 'kitchen', name: 'Cocina' },
  is_active: true,
  has_pin: true,
  pin_locked: false,
  last_access_at: null,
}

export const NOA: StaffRow = {
  id: NOA_ID,
  display_name: 'Noa Fraga',
  email: 'noa@correo.example',
  role: { id: FLOOR_ROLE_ID, key: 'floor', name: 'Sala y barra' },
  is_active: false,
  has_pin: false,
  pin_locked: false,
  last_access_at: null,
}

/** Mounts the team page in a memory router, with the devices and login pages beside it. */
export function renderTeam() {
  const services: DashboardServicesValue = {
    api: createDashboardApi('mock'),
    connect: () => () => {},
  }
  const router = createMemoryRouter(
    [
      {
        path: TEAM_ROUTE,
        element: (
          <DashboardServices.Provider value={services}>
            <TeamPage />
          </DashboardServices.Provider>
        ),
      },
      { path: DEVICES_ROUTE, element: <p>Dispositivos page</p> },
      { path: LOGIN_ROUTE, element: <p>Login page</p> },
    ],
    { initialEntries: [TEAM_ROUTE] },
  )
  render(<RouterProvider router={router} />)
  return router
}

/** The table row that holds the named person. */
export const rowOf = (name: string) => screen.getByText(name).closest('tr') as HTMLElement

/** Lets the pending requests finish, so the page has drawn their answers. */
export async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}
