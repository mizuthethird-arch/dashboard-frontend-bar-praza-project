// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router'
import { ConsolePage } from './ConsolePage'
import { CONSOLE_ROUTE, SWITCH_ROUTE } from '../auth/routes'

describe('ConsolePage', () => {
  afterEach(() => {
    cleanup()
  })

  it('draws the console heading, the placeholder home for the kitchen and the floor', () => {
    render(
      <MemoryRouter>
        <ConsolePage />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { level: 1, name: 'Consola' })).toBeTruthy()
  })

  it('opens the switch of the person from the signed-in console', async () => {
    const router = createMemoryRouter(
      [
        { path: CONSOLE_ROUTE, element: <ConsolePage /> },
        { path: SWITCH_ROUTE, element: <p>Switch page</p> },
      ],
      { initialEntries: [CONSOLE_ROUTE] },
    )
    render(<RouterProvider router={router} />)

    fireEvent.click(screen.getByRole('link', { name: 'Cambiar de persona' }))

    await waitFor(() => expect(router.state.location.pathname).toBe(SWITCH_ROUTE))
  })
})
