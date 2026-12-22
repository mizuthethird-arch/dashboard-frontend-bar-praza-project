// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { routes } from './router'
import { DISPLAY_ROUTE, PROTECTED_ROUTES } from '../features/auth/routes'
import { stubStaffApi } from '../test/stub-staff-api'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the TV board route is public', () => {
  it('is the /display address', () => {
    expect(DISPLAY_ROUTE).toBe('/display')
  })

  it('is not behind the sign-in guard', () => {
    expect(PROTECTED_ROUTES).not.toContain(DISPLAY_ROUTE)
  })

  it('opens without a session and never asks who is signed in', async () => {
    stubStaffApi()
    const router = createMemoryRouter(routes, { initialEntries: ['/display'] })
    render(<RouterProvider router={router} />)

    expect(await screen.findByRole('heading', { level: 1, name: 'Recogida' })).toBeTruthy()
    expect(router.state.location.pathname).toBe('/display')
    expect(vi.mocked(fetch).mock.calls.map(([url]) => String(url))).not.toContain(
      '/api/v1/staff/auth/me',
    )
  })
})
