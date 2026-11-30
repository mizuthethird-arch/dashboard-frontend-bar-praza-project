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
  it.each(['/dashboard', '/ajustes/equipo', '/pair', '/reset'])('is on %s', (path) => {
    render(<FloatingThemeToggle router={routerAt(path)} />)
    expect(screen.getByRole('button', { name: /Activar modo/ })).toBeTruthy()
  })

  it('is not on the login page, which has its own', () => {
    render(<FloatingThemeToggle router={routerAt('/login')} />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('appears when the visitor navigates away from the login page', async () => {
    const router = routerAt('/login')
    render(<FloatingThemeToggle router={router} />)
    await router.navigate('/dashboard')
    expect(await screen.findByRole('button', { name: /Activar modo/ })).toBeTruthy()
  })
})
