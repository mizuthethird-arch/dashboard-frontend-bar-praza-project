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
  it('does not show the Google button when no Google sign-in is configured', () => {
    render(<LoginPage authenticate={accept} />)

    expect(screen.queryByRole('button', { name: 'Continuar con Google' })).toBeNull()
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

  it('shows the fixed failure copy when the Google sign-in cannot start', async () => {
    render(<LoginPage authenticate={accept} googleSignIn={() => Promise.resolve(false)} />)

    fireEvent.click(screen.getByRole('button', { name: 'Continuar con Google' }))

    expect(await screen.findByText(GOOGLE_FAILED_MESSAGE)).toBeTruthy()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Continuar con Google' })).toBeTruthy(),
    )
  })
})
