// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { routes } from './router'
import { LOGIN_ROUTE, PROTECTED_ROUTES, TEAM_ROUTE } from '../features/auth/routes'
import { stubStaffApi } from '../test/stub-staff-api'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the team page route', () => {
  it('is the settings address under the sign-in guard', () => {
    expect(TEAM_ROUTE).toBe('/ajustes/equipo')
    expect(PROTECTED_ROUTES).toContain(TEAM_ROUTE)
  })

  it('sends a visitor who is not signed in to the login page', async () => {
    stubStaffApi()
    const router = createMemoryRouter(routes, { initialEntries: [TEAM_ROUTE] })
    render(<RouterProvider router={router} />)

    await screen.findByRole('heading', { level: 1, name: 'Acceso del equipo' })
    expect(router.state.location.pathname).toBe(LOGIN_ROUTE)
  })

  it('shows the team page to a signed-in visitor', async () => {
    stubStaffApi({ signedIn: true })
    const router = createMemoryRouter(routes, { initialEntries: [TEAM_ROUTE] })
    render(<RouterProvider router={router} />)

    expect(await screen.findByRole('heading', { level: 1, name: 'Equipo' })).toBeTruthy()
    expect(router.state.location.pathname).toBe(TEAM_ROUTE)
  })
})
