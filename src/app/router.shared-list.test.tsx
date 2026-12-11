// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { routes } from './router'
import { PROTECTED_ROUTES, SHARED_LIST_ROUTE } from '../features/auth/routes'
import { stubStaffApi } from '../test/stub-staff-api'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the shared shopping list route is public', () => {
  it('is the /lista-compra address, outside the sign-in guard', () => {
    expect(SHARED_LIST_ROUTE).toBe('/lista-compra')
    expect(PROTECTED_ROUTES).not.toContain(SHARED_LIST_ROUTE)
  })

  it('shows the list page to a visitor who is not signed in', async () => {
    stubStaffApi()
    const router = createMemoryRouter(routes, { initialEntries: ['/lista-compra'] })
    render(<RouterProvider router={router} />)

    expect(await screen.findByRole('heading', { level: 1, name: 'Lista de compra' })).toBeTruthy()
    expect(router.state.location.pathname).toBe('/lista-compra')
  })
})
