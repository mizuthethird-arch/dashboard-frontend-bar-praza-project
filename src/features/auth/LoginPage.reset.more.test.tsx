// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { LoginPage } from './LoginPage'

const accept = async () => ({ ok: true as const })
const panel = () => document.querySelector('[data-panel]') as HTMLElement
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement
const forgotCalls = (fetchMock: ReturnType<typeof vi.fn<typeof fetch>>) =>
  fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/password/forgot'))

// Opens the forgot-password request with the given email, ready to submit.
async function openRequest() {
  render(<LoginPage authenticate={accept} onSignedIn={vi.fn()} />)
  fireEvent.click(button('Continuar con correo'))
  await waitFor(() => expect(panel().dataset.panel).toBe('email'))
  fireEvent.click(button('¿Olvidaste la contraseña?'))
  await waitFor(() => expect(panel().dataset.panel).toBe('reset'))
  fireEvent.change(document.querySelector('input[name="email"]') as HTMLInputElement, {
    target: { value: 'ana@praza.es' },
  })
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the forgot-password request, in its other moments', () => {
  it('a second submit while the request is on its way sends nothing', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Promise<Response>(() => {}))
    vi.stubGlobal('fetch', fetchMock)
    await openRequest()
    const form = document.querySelector('form') as HTMLFormElement

    fireEvent.submit(form)
    fireEvent.submit(form)

    await waitFor(() => expect(forgotCalls(fetchMock)).toHaveLength(1))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(forgotCalls(fetchMock)).toHaveLength(1)
  })

  it('a refused resend shows its toast and keeps the confirmation', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(null, { status: 202 }))
    vi.stubGlobal('fetch', fetchMock)
    await openRequest()
    fireEvent.click(button('Enviar enlace'))
    await waitFor(() => expect(panel().dataset.panel).toBe('reset-sent'))

    fetchMock.mockImplementation(async () => new Response(null, { status: 429 }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    fireEvent.click(button('Reenviar'))

    expect(await screen.findByText('Demasiados intentos. Espera unos minutos.')).toBeTruthy()
    expect(panel().dataset.panel).toBe('reset-sent')
  })
})
