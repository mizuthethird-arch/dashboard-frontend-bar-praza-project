// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { LoginPage } from './LoginPage'
import { PIN_NEW_ROUTE } from './routes'
import type { RememberedDevice } from './device'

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

const DEVICE: RememberedDevice = {
  name: 'Tablet barra · consola',
  initials: 'AR',
  displayName: 'Ana Ruiz',
  emailMasked: 'a***@praza.es',
  lockedUntil: null,
}

const profile = (role: string) => ({
  user: { id: 'u1', email: 'ana@praza.es', displayName: 'Ana Ruiz' },
  staff: { id: 's1', venueId: 'v1', role },
})

function api(verify: () => Response) {
  const fetchMock = vi.fn<typeof fetch>(async (input) => {
    const path = String(input)
    if (path.endsWith('/magic-link')) return json(202)
    if (path.endsWith('/magic-link/verify')) return verify()
    return json(404)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const requestCalls = (fetchMock: ReturnType<typeof api>) =>
  fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/magic-link'))

// Opens the forgot-PIN request from the PIN screen.
async function openForgotPin() {
  render(<LoginPage authenticate={accept} onSignedIn={vi.fn()} pinDevice={DEVICE} />)
  await waitFor(() => expect(panel().dataset.panel).toBe('pin'), SLOW)
  fireEvent.click(button('¿Olvidaste tu PIN?'))
  await waitFor(() => expect(panel().dataset.panel).toBe('forgot-pin'), SLOW)
}

const typeEmail = (email: string) =>
  fireEvent.change(document.querySelector('input[name="email"]') as HTMLInputElement, {
    target: { value: email },
  })

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  localStorage.clear()
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('the forgot-PIN flow', () => {
  it('the PIN screen offers "¿Olvidaste tu PIN?", which opens the request', async () => {
    api(() => json(200, profile('owner')))
    await openForgotPin()

    expect(screen.getByRole('heading', { level: 1, name: 'Restablecer PIN' })).toBeTruthy()
    expect(
      screen.getByText(
        'Escribe tu correo del equipo y te enviaremos un enlace para crear un PIN nuevo.',
      ),
    ).toBeTruthy()
  })

  it('the request is refused for an email that is not written, and sends nothing', async () => {
    const fetchMock = api(() => json(200, profile('owner')))
    await openForgotPin()

    typeEmail('no-es-un-correo')
    fireEvent.click(button('Enviar enlace'))

    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(requestCalls(fetchMock)).toHaveLength(0)
  })

  it('a valid email asks for the code and link, and shows the code screen', async () => {
    const fetchMock = api(() => json(200, profile('owner')))
    await openForgotPin()

    typeEmail('ana@praza.es')
    fireEvent.click(button('Enviar enlace'))

    await waitFor(() => expect(panel().dataset.panel).toBe('sent'), SLOW)
    expect(requestCalls(fetchMock)).toHaveLength(1)
    expect(boxes()).toHaveLength(6)
  })

  it('a code that follows the forgot-PIN request goes on to set a PIN, not to the home', async () => {
    const onSignedIn = vi.fn()
    api(() => json(200, profile('owner')))
    render(<LoginPage authenticate={accept} onSignedIn={onSignedIn} pinDevice={DEVICE} />)
    await waitFor(() => expect(panel().dataset.panel).toBe('pin'), SLOW)
    fireEvent.click(button('¿Olvidaste tu PIN?'))
    await waitFor(() => expect(panel().dataset.panel).toBe('forgot-pin'), SLOW)
    typeEmail('ana@praza.es')
    fireEvent.click(button('Enviar enlace'))
    await waitFor(() => expect(panel().dataset.panel).toBe('sent'), SLOW)

    fireEvent.click(boxes()[0].ownerDocument.querySelector('input') as HTMLElement)
    boxes().forEach((box, index) =>
      fireEvent.change(box, { target: { value: String((index + 1) % 10) } }),
    )

    await waitFor(() => expect(onSignedIn).toHaveBeenCalledWith(PIN_NEW_ROUTE), { timeout: 15_000 })
  }, 20_000)

  it('the locked card offers the same request', async () => {
    api(() => json(200, profile('owner')))
    render(
      <LoginPage
        authenticate={accept}
        onSignedIn={vi.fn()}
        pinDevice={{ ...DEVICE, lockedUntil: new Date(Date.now() + 3_600_000) }}
      />,
    )

    fireEvent.click(
      within(await screen.findByRole('alert', {}, SLOW)).getByRole('button', {
        name: '¿Olvidaste tu PIN?',
      }),
    )

    await waitFor(() => expect(panel().dataset.panel).toBe('forgot-pin'), SLOW)
  }, 15_000)

  it('the change to the request slides out, then in, like the other views', async () => {
    api(() => json(200, profile('owner')))
    render(<LoginPage authenticate={accept} onSignedIn={vi.fn()} pinDevice={DEVICE} />)
    await waitFor(() => expect(panel().dataset.panel).toBe('pin'), SLOW)

    fireEvent.click(button('¿Olvidaste tu PIN?'))

    await waitFor(() => expect(panel().dataset.motion).toBe('leave'), SLOW)
    await waitFor(() => expect(panel().dataset.panel).toBe('forgot-pin'), SLOW)
    expect(panel().dataset.motion).toBe('enter')
  })

  it('Volver on the request goes back to the PIN screen', async () => {
    api(() => json(200, profile('owner')))
    await openForgotPin()

    fireEvent.click(button('Volver'))

    await waitFor(() => expect(panel().dataset.panel).toBe('pin'), SLOW)
  })

  it('a second press while the request is on its way sends nothing', async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) =>
      String(input).endsWith('/magic-link') ? new Promise<Response>(() => {}) : json(404),
    )
    vi.stubGlobal('fetch', fetchMock)
    await openForgotPin()

    typeEmail('ana@praza.es')
    const form = document.querySelector('form') as HTMLFormElement
    fireEvent.submit(form)
    fireEvent.submit(form)

    await waitFor(() =>
      expect(requestCalls({ mock: { calls: fetchMock.mock.calls } } as never)).toHaveLength(1),
    )
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(requestCalls({ mock: { calls: fetchMock.mock.calls } } as never)).toHaveLength(1)
  })

  it('never keeps the email or the code in browser storage', async () => {
    api(() => json(200, profile('owner')))
    await openForgotPin()
    typeEmail('ana@praza.es')
    fireEvent.click(button('Enviar enlace'))
    await waitFor(() => expect(panel().dataset.panel).toBe('sent'), SLOW)

    expect(localStorage.length + sessionStorage.length).toBe(0)
  })
})
