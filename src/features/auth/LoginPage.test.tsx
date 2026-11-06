// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { LoginPage } from './LoginPage'

afterEach(() => {
  cleanup()
  delete document.documentElement.dataset.theme
})

describe('LoginPage', () => {
  it('shows the team access heading and the brand name', () => {
    render(<LoginPage />)

    expect(screen.getByRole('heading', { level: 1, name: 'Acceso del equipo' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Bar Praza' })).toBeTruthy()
  })

  it('enables the email sign-in button', () => {
    render(<LoginPage />)

    const button = screen.getByRole('button', { name: 'Continuar con correo' }) as HTMLButtonElement
    expect(button.disabled).toBe(false)
  })

  it('keeps the PIN sign-in button disabled', () => {
    render(<LoginPage />)

    const button = screen.getByRole('button', { name: 'Continuar con PIN' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
  })

  it('switches to the night theme and back', () => {
    render(<LoginPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Activar modo noche' }))
    expect(document.documentElement.dataset.theme).toBe('night')

    fireEvent.click(screen.getByRole('button', { name: 'Activar modo día' }))
    expect(document.documentElement.dataset.theme).toBeUndefined()
  })

  it('renders every artwork figure once, as a decorative drawing', () => {
    render(<LoginPage />)

    const figures = Array.from(document.querySelectorAll('svg[data-figure]'))
    const names = figures.map((figure) => figure.getAttribute('data-figure')).sort()

    expect(names).toEqual(['arcs', 'bartender', 'hola', 'olive', 'pigeon', 'squiggle'])
    // The artwork is decoration: a screen reader must not announce six drawings.
    for (const figure of figures) {
      expect(figure.getAttribute('aria-hidden')).toBe('true')
      expect(figure.getAttribute('role')).toBeNull()
    }
  })

  it('spells the sign on the badge correctly', () => {
    render(<LoginPage />)

    // The exported artwork arrived with a double-encoded "¡"; the sign is part of
    // the Spanish copy, so it must read exactly like the reference.
    expect(document.querySelector('svg[data-figure="hola"] text')?.textContent).toBe('¡HOLA!')
  })

  it('keeps the figures and their colours driven by the theme', () => {
    render(<LoginPage />)

    const before = document.querySelectorAll('svg[data-figure]').length
    fireEvent.click(screen.getByRole('button', { name: 'Activar modo noche' }))

    // The drawing is the same markup in both themes; only the palette changes.
    expect(document.querySelectorAll('svg[data-figure]').length).toBe(before)
    expect(document.querySelector('html')?.dataset.theme).toBe('night')
  })

  it('associates the disabled PIN button with the explanation that enables it', () => {
    render(<LoginPage />)

    const pin = screen.getByRole('button', { name: 'Continuar con PIN' })
    expect((pin as HTMLButtonElement).disabled).toBe(true)

    const helpId = pin.getAttribute('aria-describedby')
    expect(helpId).toBeTruthy()
    const help = document.getElementById(helpId as string)
    expect(help?.textContent).toContain('El PIN se activa')
  })

  it('has a single level-one heading and the internal-use caption', () => {
    render(<LoginPage />)

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByText(/Uso interno/)).toBeTruthy()
  })
})
