// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { routes } from './router'
import { PAIR_ROUTE, PROTECTED_ROUTES } from '../features/auth/routes'
import { stubStaffApi } from '../test/stub-staff-api'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the pairing route is public', () => {
  it('is the /pair address', () => {
    expect(PAIR_ROUTE).toBe('/pair')
  })

  it('is not behind the sign-in guard', () => {
    expect(PROTECTED_ROUTES).not.toContain(PAIR_ROUTE)
  })

  it('shows the pairing screen at /pair to a visitor who is not signed in', async () => {
    stubStaffApi()
    const router = createMemoryRouter(routes, { initialEntries: ['/pair'] })
    render(<RouterProvider router={router} />)

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Escribe el código del panel' }),
    ).toBeTruthy()
    expect(router.state.location.pathname).toBe('/pair')
  })

  it('shows the pairing screen at /pair to a signed-in visitor too', async () => {
    stubStaffApi({ signedIn: true })
    const router = createMemoryRouter(routes, { initialEntries: ['/pair'] })
    render(<RouterProvider router={router} />)

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Escribe el código del panel' }),
    ).toBeTruthy()
    expect(router.state.location.pathname).toBe('/pair')
  })
})
