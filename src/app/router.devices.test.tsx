// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { routes } from './router'
import { DEVICES_ROUTE, LOGIN_ROUTE, PROTECTED_ROUTES } from '../features/auth/routes'
import { stubStaffApi } from '../test/stub-staff-api'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the devices page route', () => {
  it('is the settings address under the sign-in guard', () => {
    expect(DEVICES_ROUTE).toBe('/ajustes/dispositivos')
    expect(PROTECTED_ROUTES).toContain(DEVICES_ROUTE)
  })

  it('sends a visitor who is not signed in to the login page', async () => {
    stubStaffApi()
    const router = createMemoryRouter(routes, { initialEntries: [DEVICES_ROUTE] })
    render(<RouterProvider router={router} />)

    await screen.findByRole('heading', { level: 1, name: 'Acceso del equipo' })
    expect(router.state.location.pathname).toBe(LOGIN_ROUTE)
  })

  it('shows the devices page to a signed-in visitor', async () => {
    stubStaffApi({ signedIn: true })
    const router = createMemoryRouter(routes, { initialEntries: [DEVICES_ROUTE] })
    render(<RouterProvider router={router} />)

    expect(await screen.findByRole('heading', { level: 1, name: 'Dispositivos' })).toBeTruthy()
    expect(router.state.location.pathname).toBe(DEVICES_ROUTE)
  })
})
