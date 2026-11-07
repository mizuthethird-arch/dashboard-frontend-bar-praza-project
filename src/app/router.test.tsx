// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { routes } from './router'
import { LOADING_MS, LOCK_MS } from '../features/auth/sign-in-timing'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('routes', () => {
  it('renders the login page at /auth/login', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/auth/login'] })
    render(<RouterProvider router={router} />)

    expect(await screen.findByRole('heading', { level: 1, name: 'Acceso del equipo' })).toBeTruthy()
  })

  it('redirects the root path to /auth/login', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/'] })
    render(<RouterProvider router={router} />)

    await screen.findByRole('heading', { level: 1, name: 'Acceso del equipo' })
    expect(router.state.location.pathname).toBe('/auth/login')
  })

  it('sends an unknown path to the login page', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/does-not-exist'] })
    render(<RouterProvider router={router} />)

    await screen.findByRole('heading', { level: 1, name: 'Acceso del equipo' })
    expect(router.state.location.pathname).toBe('/auth/login')
  })
  it('renders the dashboard at /dashboard', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/dashboard'] })
    render(<RouterProvider router={router} />)

    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeTruthy()
  })

  it('sends the visitor to /dashboard after the sign-in sequence', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
    }))
    const router = createMemoryRouter(routes, { initialEntries: ['/auth/login'] })
    render(<RouterProvider router={router} />)

    fireEvent.click(screen.getByRole('button', { name: 'Continuar con correo' }))
    fireEvent.change(screen.getByLabelText('Correo electrónico'), {
      target: { value: 'ana@praza.es' },
    })
    fireEvent.change(screen.getByLabelText('Contraseña'), {
      target: { value: 'una-clave-larga-1' },
    })
    fireEvent.submit(screen.getByLabelText('Correo electrónico').closest('form') as HTMLElement)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LOCK_MS)
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LOADING_MS)
    })

    expect(router.state.location.pathname).toBe('/dashboard')
  })
})
