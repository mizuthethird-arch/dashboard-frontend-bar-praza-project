// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { routes } from './router'
import { INVALID_CREDENTIALS_MESSAGE } from '../features/auth/api'
import { LOADING_MS, LOCK_MS } from '../features/auth/sign-in-timing'
import { stubStaffApi } from '../test/stub-staff-api'

const SESSION = {
  user: { id: 'u-1', email: 'encargado@example.com', displayName: 'Encargado Test' },
  staff: { id: 's-1', venueId: 'v-1', role: 'encargado' },
}

beforeEach(() => {
  stubStaffApi()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('routes', () => {
  it('renders the login page at /login', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/login'] })
    render(<RouterProvider router={router} />)

    expect(await screen.findByRole('heading', { level: 1, name: 'Acceso del equipo' })).toBeTruthy()
  })

  it('redirects the root path to /login', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/'] })
    render(<RouterProvider router={router} />)

    await screen.findByRole('heading', { level: 1, name: 'Acceso del equipo' })
    expect(router.state.location.pathname).toBe('/login')
  })

  it('keeps the old /auth/login address working by sending it to the new one', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/auth/login'] })
    render(<RouterProvider router={router} />)

    await screen.findByRole('heading', { level: 1, name: 'Acceso del equipo' })
    expect(router.state.location.pathname).toBe('/login')
  })

  it('sends the old API address of the page to /login', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/api/v1/staff/auth/login'] })
    render(<RouterProvider router={router} />)

    await screen.findByRole('heading', { level: 1, name: 'Acceso del equipo' })
    expect(router.state.location.pathname).toBe('/login')
  })

  it('sends an unknown path to the login page', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/does-not-exist'] })
    render(<RouterProvider router={router} />)

    await screen.findByRole('heading', { level: 1, name: 'Acceso del equipo' })
    expect(router.state.location.pathname).toBe('/login')
  })

  it('renders the dashboard at /dashboard for a signed-in visitor', async () => {
    stubStaffApi({ signedIn: true })
    const router = createMemoryRouter(routes, { initialEntries: ['/dashboard'] })
    render(<RouterProvider router={router} />)

    expect(await screen.findByRole('heading', { level: 1, name: 'Hoy en la praza' })).toBeTruthy()
  })

  it.each(['/', '/auth/login', '/api/v1/staff/auth/login', '/login', '/does-not-exist'])(
    'sends a signed-in visitor from %s on to /dashboard',
    async (path) => {
      stubStaffApi({ signedIn: true })
      const router = createMemoryRouter(routes, { initialEntries: [path] })
      render(<RouterProvider router={router} />)

      expect(await screen.findByRole('heading', { level: 1, name: 'Hoy en la praza' })).toBeTruthy()
      expect(router.state.location.pathname).toBe('/dashboard')
    },
  )

  it('does not show the login form to a signed-in visitor', async () => {
    stubStaffApi({ signedIn: true })
    const router = createMemoryRouter(routes, { initialEntries: ['/login'] })
    render(<RouterProvider router={router} />)

    await screen.findByRole('heading', { level: 1, name: 'Hoy en la praza' })
    expect(screen.queryByLabelText('Correo electrónico')).toBeNull()
  })

  it('sends the visitor to /dashboard after the sign-in sequence, once the API accepts', async () => {
    vi.useFakeTimers()
    stubStaffApi({ loginAnswer: () => new Response(JSON.stringify(SESSION), { status: 200 }) })
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
    }))
    const router = createMemoryRouter(routes, { initialEntries: ['/login'] })
    render(<RouterProvider router={router} />)
    // The login route has a loader, so the form appears once it has run.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })

    fireEvent.click(screen.getByRole('button', { name: 'Continuar con correo' }))
    fireEvent.change(screen.getByLabelText('Correo electrónico'), {
      target: { value: 'ana@praza.es' },
    })
    fireEvent.change(screen.getByLabelText('Contraseña'), {
      target: { value: 'una-clave-larga-1' },
    })
    fireEvent.submit(screen.getByLabelText('Correo electrónico').closest('form') as HTMLElement)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LOCK_MS)
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LOADING_MS)
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })

    expect(router.state.location.pathname).toBe('/dashboard')
  })

  it('stays on the login page when the API refuses the credentials', async () => {
    vi.useFakeTimers()
    stubStaffApi({ loginAnswer: () => new Response('{}', { status: 401 }) })
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
    }))
    const router = createMemoryRouter(routes, { initialEntries: ['/login'] })
    render(<RouterProvider router={router} />)
    // The login route has a loader, so the form appears once it has run.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })

    fireEvent.click(screen.getByRole('button', { name: 'Continuar con correo' }))
    fireEvent.change(screen.getByLabelText('Correo electrónico'), {
      target: { value: 'ana@praza.es' },
    })
    fireEvent.change(screen.getByLabelText('Contraseña'), {
      target: { value: 'una-clave-larga-1' },
    })
    fireEvent.submit(screen.getByLabelText('Correo electrónico').closest('form') as HTMLElement)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LOCK_MS + LOADING_MS)
    })

    expect(router.state.location.pathname).toBe('/login')
    expect(screen.getByRole('alert').textContent).toBe(INVALID_CREDENTIALS_MESSAGE)
  })
})

describe('protected routes', () => {
  it('sends a signed-out visitor from /dashboard to the login page', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/dashboard'] })
    render(<RouterProvider router={router} />)

    await screen.findByRole('heading', { level: 1, name: 'Acceso del equipo' })
    expect(router.state.location.pathname).toBe('/login')
    expect(screen.queryByRole('heading', { level: 1, name: 'Hoy en la praza' })).toBeNull()
  })

  it('replaces the protected entry, so Back does not return to it', async () => {
    const router = createMemoryRouter(routes, {
      initialEntries: ['/login', '/dashboard'],
    })
    render(<RouterProvider router={router} />)

    await screen.findByRole('heading', { level: 1, name: 'Acceso del equipo' })
    await act(async () => {
      await router.navigate(-1)
    })

    expect(router.state.location.pathname).toBe('/login')
  })

  it('lets a signed-in visitor through, and locks the route again once the API ends the session', async () => {
    const staff = stubStaffApi({ signedIn: true })
    const router = createMemoryRouter(routes, { initialEntries: ['/dashboard'] })
    render(<RouterProvider router={router} />)
    await screen.findByRole('heading', { level: 1, name: 'Hoy en la praza' })

    staff.setSignedIn(false)
    await act(async () => {
      await router.navigate('/login')
      await router.navigate('/dashboard')
    })

    expect(router.state.location.pathname).toBe('/login')
  })

  it('re-checks with the API on every visit, so Back cannot show a dashboard the API no longer accepts', async () => {
    const staff = stubStaffApi({ signedIn: true })
    const router = createMemoryRouter(routes, { initialEntries: ['/dashboard'] })
    render(<RouterProvider router={router} />)
    await screen.findByRole('heading', { level: 1, name: 'Hoy en la praza' })

    staff.setSignedIn(false)
    await act(async () => {
      await router.navigate('/login')
    })
    await act(async () => {
      await router.navigate(-1)
    })

    expect(router.state.location.pathname).toBe('/login')
  })

  it('protects every route behind the guard, not only /dashboard', () => {
    const guarded = routes.find((route) => route.children)

    expect(guarded?.loader).toBeTypeOf('function')
    expect(guarded?.children?.map((route) => route.path)).toContain('/dashboard')
    expect(routes.filter((route) => route.path === '/dashboard')).toEqual([])
  })
})
