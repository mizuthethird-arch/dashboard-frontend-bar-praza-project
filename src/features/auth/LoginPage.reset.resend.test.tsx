// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { LoginPage } from './LoginPage'

const accept = async () => ({ ok: true as const })
const panel = () => document.querySelector('[data-panel]') as HTMLElement
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement
const forgotCalls = (fetchMock: ReturnType<typeof vi.fn<typeof fetch>>) =>
  fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/password/forgot'))

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the forgot confirmation', () => {
  it('holds Reenviar for 60 seconds, then sends the same email again', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(null, { status: 202 }))
    vi.stubGlobal('fetch', fetchMock)
    render(<LoginPage authenticate={accept} onSignedIn={vi.fn()} />)
    fireEvent.click(button('Continuar con correo'))
    await waitFor(() => expect(panel().dataset.panel).toBe('email'))
    fireEvent.click(button('¿Olvidaste la contraseña?'))
    await waitFor(() => expect(panel().dataset.panel).toBe('reset'))
    fireEvent.change(document.querySelector('input[name="email"]') as HTMLInputElement, {
      target: { value: 'ana@praza.es' },
    })
    fireEvent.click(button('Enviar enlace'))
    await waitFor(() => expect(panel().dataset.panel).toBe('reset-sent'))

    expect(button('Reenviar en 60 s').disabled).toBe(true)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    fireEvent.click(button('Reenviar'))

    await waitFor(() => expect(forgotCalls(fetchMock)).toHaveLength(2))
    const [, init] = forgotCalls(fetchMock)[1] as unknown as [string, RequestInit]
    expect(JSON.parse(init.body as string).email).toBe('ana@praza.es')
  })
})
