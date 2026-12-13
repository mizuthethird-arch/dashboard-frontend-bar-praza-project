// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render as renderPlain, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'
import { DASHBOARD_ROUTE } from '../auth/routes'
import { NoAccess } from './NoAccess'

const render = (ui: ReactElement) => renderPlain(ui, { wrapper: MemoryRouter })

afterEach(cleanup)

describe('the page for a role without access', () => {
  it('says so in one heading and one line, centred on the page', () => {
    render(<NoAccess />)

    expect(screen.getByRole('heading', { level: 1, name: 'Sin acceso' })).toBeTruthy()
    expect(screen.getByText('Tu rol no puede abrir esta página.')).toBeTruthy()
    expect(screen.getByRole('main').className).toContain('items-center')
    expect(screen.getByRole('main').className).toContain('text-center')
  })

  it('shows the wordmark as decoration that a screen reader skips', () => {
    render(<NoAccess />)

    const wordmark = screen.getByText('PRAZA')
    expect(wordmark.closest('[aria-hidden="true"]')).toBeTruthy()
  })

  it('offers the way back to the dashboard', () => {
    render(<NoAccess />)

    expect(screen.getByRole('link', { name: 'Volver al resumen' }).getAttribute('href')).toBe(
      DASHBOARD_ROUTE,
    )
  })
})
