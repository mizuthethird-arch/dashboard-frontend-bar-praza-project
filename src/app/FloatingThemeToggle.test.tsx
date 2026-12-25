// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { createMemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { FloatingThemeToggle } from './FloatingThemeToggle'

function routerAt(path: string) {
  return createMemoryRouter([{ path: '*', element: null }], { initialEntries: [path] })
}

afterEach(cleanup)

describe('the floating theme toggle', () => {
  it.each([
    '/console',
    '/cocina',
    '/switch',
    '/lista-compra',
    '/auth/magic',
    '/auth/google/callback',
  ])('is on %s', (path) => {
    render(<FloatingThemeToggle router={routerAt(path)} />)
    expect(screen.getByRole('button', { name: /Activar modo/ })).toBeTruthy()
  })

  it.each([
    '/login',
    '/display',
    '/pair',
    '/auth/invite',
    '/auth/reset',
    '/auth/second-factor',
    '/staff/pin/new',
    '/pedidos',
    '/reservas',
    '/reservas/eventos',
    '/mesas',
    '/canales',
    '/turnos',
    '/turnos/cuadrante',
    '/mi-jornada',
    '/opiniones',
    '/tomar-pedido',
    '/crecimiento/promos',
    '/dashboard',
    '/ajustes/equipo',
    '/no-existe',
  ])('is not on %s', (path) => {
    render(<FloatingThemeToggle router={routerAt(path)} />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('appears when the visitor navigates to a page that needs it', async () => {
    const router = routerAt('/login')
    render(<FloatingThemeToggle router={router} />)
    await router.navigate('/console')
    expect(await screen.findByRole('button', { name: /Activar modo/ })).toBeTruthy()
  })
})
