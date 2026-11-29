// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { LoginPage } from './LoginPage'
import { RATE_LIMIT_LINK_MESSAGE, SERVER_ERROR_MESSAGE } from './magic-link'

const accept = async () => ({ ok: true as const })
const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })
const panel = () => document.querySelector('[data-panel]') as HTMLElement
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement
const boxes = () =>
  screen
    .getAllByRole('textbox')
    .filter((el) => el.getAttribute('aria-label')?.startsWith('Dígito ')) as HTMLInputElement[]
const codeField = () => boxes()[0]
function typeCode(code: string) {
  code
    .split('')
    .forEach((digit, index) => fireEvent.change(boxes()[index], { target: { value: digit } }))
}
const SLOW = { timeout: 8000 }
const SENT = 'Te hemos enviado un código y un enlace. Introduce el código o pulsa el enlace.'

const profile = (role: string) => ({
  user: { id: 'u1', email: 'ana@praza.es', displayName: 'Ana Ruiz' },
  staff: { id: 's1', venueId: 'v1', role },
})

// Answers the request with 202 and the verify with the given answer.
function answerApi(verify: () => Response | Promise<Response>) {
  const fetchMock = vi.fn<typeof fetch>(async (input) => {
    const path = String(input)
    if (path.endsWith('/magic-link')) return json(202)
    if (path.endsWith('/magic-link/verify')) return verify()
    return json(404)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

// Opens the code screen: the email view, the magic form, then the request.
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
  localStorage.clear()
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('the code screen after the request', () => {
  it('stays in the same view, with the six-digit field and the text', async () => {
    answerApi(() => json(200, profile('kitchen')))
    await openCodeScreen()

    expect(screen.getByText(SENT)).toBeTruthy()
    expect(codeField().getAttribute('inputmode')).toBe('numeric')
    expect(codeField().getAttribute('autocomplete')).toBe('one-time-code')
    expect(codeField().maxLength).toBe(6)
  })

  it('signs in with the six digits once they are all typed, and lands on the role home', async () => {
    const onSignedIn = vi.fn()
    const fetchMock = answerApi(() => json(200, profile('kitchen')))
    render(<LoginPage authenticate={accept} onSignedIn={onSignedIn} />)
    fireEvent.click(button('Continuar con correo'))
    await waitFor(() => expect(panel().dataset.panel).toBe('email'), SLOW)
    fireEvent.click(button('Entrar con un enlace por email'))
    await waitFor(() => expect(panel().dataset.panel).toBe('magic'), SLOW)
    fireEvent.change(document.querySelector('input[name="email"]') as HTMLInputElement, {
      target: { value: 'ana@praza.es' },
    })
    fireEvent.click(button('Enviar enlace mágico'))
    await waitFor(() => expect(panel().dataset.panel).toBe('sent'), SLOW)

    typeCode('12345')
    expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/verify'))).toHaveLength(0)
    typeCode('123456')

    await waitFor(() => expect(onSignedIn).toHaveBeenCalledWith('/dashboard'), SLOW)
    const verify = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/verify'))
    expect(JSON.parse((verify?.[1] as RequestInit).body as string)).toEqual({
      email: 'ana@praza.es',
      code: '123456',
    })
  }, 15_000)

  it('takes a pasted code, keeps only the digits, and sends it once', async () => {
    const fetchMock = answerApi(() =>
      json(400, { error: { code: 'invalid_code', attempts_left: 4 } }),
    )
    await openCodeScreen()

    fireEvent.paste(boxes()[0], { clipboardData: { getData: () => '12 34-56' } })

    await waitFor(() =>
      expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/verify'))).toHaveLength(
        1,
      ),
    )
  })

  it('says how many attempts are left on a wrong code, and clears the field', async () => {
    answerApi(() => json(400, { error: { code: 'invalid_code', attempts_left: 2 } }))
    await openCodeScreen()

    typeCode('000000')

    expect(
      await screen.findByText('Código incorrecto. Te quedan 2 intentos.', {}, SLOW),
    ).toBeTruthy()
    expect(boxes().every((box) => box.value === '')).toBe(true)
    expect(panel().dataset.panel).toBe('sent')
  })

  it('uses the singular for the last attempt', async () => {
    answerApi(() => json(400, { error: { code: 'invalid_code', attempts_left: 1 } }))
    await openCodeScreen()

    typeCode('000000')

    expect(await screen.findByText('Código incorrecto. Te queda 1 intento.', {}, SLOW)).toBeTruthy()
  })

  it('shows the expired state after the fifth wrong code, with a button for a new one', async () => {
    answerApi(() => json(400, { error: { code: 'invalid_code', attempts_left: 0 } }))
    await openCodeScreen()

    typeCode('000000')

    expect(await screen.findByText('El código ha caducado.', {}, SLOW)).toBeTruthy()
    expect(screen.queryAllByRole('textbox')).toHaveLength(0)
    fireEvent.click(button('Pedir un código nuevo'))
    await waitFor(() => expect(boxes()).toHaveLength(6), SLOW)
  })

  it('shows the expired state when the API says the code has expired', async () => {
    answerApi(() => json(410))
    await openCodeScreen()

    typeCode('123456')

    expect(await screen.findByText('El código ha caducado.', {}, SLOW)).toBeTruthy()
  })

  it('says to wait on a rate limit, and keeps the field', async () => {
    answerApi(() => json(429))
    await openCodeScreen()

    typeCode('123456')

    expect(await screen.findByText(RATE_LIMIT_LINK_MESSAGE, {}, SLOW)).toBeTruthy()
    expect(codeField()).toBeTruthy()
  })

  it('never shows the connection message for an HTTP error on the code', async () => {
    answerApi(() => json(500))
    await openCodeScreen()

    typeCode('123456')

    expect(await screen.findByText(SERVER_ERROR_MESSAGE, {}, SLOW)).toBeTruthy()
    expect(
      screen.queryByText(
        'No pudimos conectar con el servidor. Inténtalo de nuevo en unos minutos.',
      ),
    ).toBeNull()
  })
})
