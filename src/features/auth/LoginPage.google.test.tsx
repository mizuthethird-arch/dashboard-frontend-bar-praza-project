// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { LoginPage } from './LoginPage'
import { GOOGLE_FAILED_MESSAGE } from './google-callback'
import type { AuthOutcome } from './api'

const accept = () => Promise.resolve({ ok: true } as AuthOutcome)

afterEach(() => {
  cleanup()
})

describe('LoginPage Google sign-in', () => {
  it('shows the Google button inactive when no Google sign-in is configured', () => {
    render(<LoginPage authenticate={accept} />)

    const button = screen.getByRole('button', { name: 'Continuar con Google' })
    expect((button as HTMLButtonElement).disabled).toBe(true)
  })

  it('shows the Google button between the email and PIN options', () => {
    render(<LoginPage authenticate={accept} googleSignIn={() => Promise.resolve(true)} />)

    const names = screen.getAllByRole('button').map((button) => button.textContent)
    const google = names.indexOf('Continuar con Google')
    expect(google).toBeGreaterThan(names.indexOf('Continuar con correo'))
    expect(google).toBeLessThan(names.indexOf('Continuar con PIN'))
  })

  it('starts the Google sign-in when the button is pressed', () => {
    const googleSignIn = vi.fn(() => Promise.resolve(true))
    render(<LoginPage authenticate={accept} googleSignIn={googleSignIn} />)

    fireEvent.click(screen.getByRole('button', { name: 'Continuar con Google' }))

    expect(googleSignIn).toHaveBeenCalledTimes(1)
  })

  it('starts one attempt on a double click, marks the button busy and keeps its focus', () => {
    const googleSignIn = vi.fn(() => new Promise<boolean>(() => {}))
    render(<LoginPage authenticate={accept} googleSignIn={googleSignIn} />)
    const button = screen.getByRole('button', { name: 'Continuar con Google' })

    button.focus()
    fireEvent.click(button)
    fireEvent.click(button)

    expect(googleSignIn).toHaveBeenCalledTimes(1)
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(document.activeElement).toBe(button)
  })

  it('shows the leaving screen once the Google sign-in has started', async () => {
    render(<LoginPage authenticate={accept} googleSignIn={() => Promise.resolve(true)} />)

    fireEvent.click(screen.getByRole('button', { name: 'Continuar con Google' }))

    expect(await screen.findByRole('heading', { name: 'Te llevamos a Google' })).toBeTruthy()
    expect(screen.getByText('Abriendo Google…')).toBeTruthy()
  })

  it('frees the button again when the Google sign-in cannot start', async () => {
    render(<LoginPage authenticate={accept} googleSignIn={() => Promise.resolve(false)} />)
    const button = screen.getByRole('button', { name: 'Continuar con Google' })

    fireEvent.click(button)

    await waitFor(() => expect(button.getAttribute('aria-disabled')).toBe('false'))
  })

  it('shows the fixed failure copy when the Google sign-in cannot start', async () => {
    render(<LoginPage authenticate={accept} googleSignIn={() => Promise.resolve(false)} />)

    fireEvent.click(screen.getByRole('button', { name: 'Continuar con Google' }))

    expect(await screen.findByText(GOOGLE_FAILED_MESSAGE)).toBeTruthy()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Continuar con Google' })).toBeTruthy(),
    )
  })
})
