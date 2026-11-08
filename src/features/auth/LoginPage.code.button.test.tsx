// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { LoginPage } from './LoginPage'

const accept = async () => ({ ok: true as const })
const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })
const panel = () => document.querySelector('[data-panel]') as HTMLElement
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement
const boxes = () =>
  screen
    .getAllByRole('textbox')
    .filter((el) => el.getAttribute('aria-label')?.startsWith('Dígito ')) as HTMLInputElement[]
const SLOW = { timeout: 8000 }

async function openCodeScreen() {
  render(<LoginPage authenticate={accept} onSignedIn={vi.fn()} />)
  fireEvent.click(button('Continuar con correo'))
  await waitFor(() => expect(panel().dataset.panel).toBe('email'), SLOW)
  fireEvent.click(button('Entrar con un enlace por email'))
  await waitFor(() => expect(panel().dataset.panel).toBe('magic'), SLOW)
  fireEvent.change(document.querySelector('input[name="email"]') as HTMLInputElement, {
    target: { value: 'ana@praza.es' },
  })
  fireEvent.click(button('Enviar enlace mágico'))
  await waitFor(() => expect(panel().dataset.panel).toBe('sent'), SLOW)
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) =>
      String(input).endsWith('/magic-link') ? json(202) : json(404),
    ),
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the sign-in button on the code screen', () => {
  it('is off until all six digits are typed', async () => {
    await openCodeScreen()

    expect(button('Iniciar sesión').disabled).toBe(true)
    fireEvent.change(boxes()[0], { target: { value: '1' } })
    fireEvent.change(boxes()[1], { target: { value: '2' } })
    expect(button('Iniciar sesión').disabled).toBe(true)
  })

  it('draws the code as six boxes, one digit each, like the PIN', async () => {
    await openCodeScreen()

    expect(boxes()).toHaveLength(6)
    expect(boxes().every((box) => box.maxLength === 6)).toBe(true)
  })
})
