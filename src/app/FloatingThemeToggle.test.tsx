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
  it.each(['/pair', '/reset', '/switch', '/console'])('is on %s', (path) => {
    render(<FloatingThemeToggle router={routerAt(path)} />)
    expect(screen.getByRole('button', { name: /Activar modo/ })).toBeTruthy()
  })

  it.each(['/dashboard', '/dashboard/carta', '/ajustes/equipo', '/contenido/agenda', '/clientes'])(
    'is not on %s, whose sidebar has its own',
    (path) => {
      render(<FloatingThemeToggle router={routerAt(path)} />)
      expect(screen.queryByRole('button')).toBeNull()
    },
  )

  it('is not on the login page, which has its own', () => {
    render(<FloatingThemeToggle router={routerAt('/login')} />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('is not on the TV board, which nobody touches', () => {
    render(<FloatingThemeToggle router={routerAt('/display')} />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('appears when the visitor navigates away from the login page', async () => {
    const router = routerAt('/login')
    render(<FloatingThemeToggle router={router} />)
    await router.navigate('/pair')
    expect(await screen.findByRole('button', { name: /Activar modo/ })).toBeTruthy()
  })
})
