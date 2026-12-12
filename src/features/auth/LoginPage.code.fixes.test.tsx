// @vitest-environment jsdom
import { StrictMode } from 'react'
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
const SERVER = 'Algo ha ido mal en el servidor. Inténtalo de nuevo en unos minutos.'

const profile = (role: string) => ({
  user: { id: 'u1', email: 'ana@praza.es', displayName: 'Ana Ruiz' },
  staff: { id: 's1', venueId: 'v1', role },
  staff_id: 's1',
  permissions: [],
  role_name: 'Encargado',
  has_pin: true,
  display_name: 'Ana Ruiz',
  role,
})

// Records every call to the magic-link endpoints; the verify answer is up to the test.
function api(verify: () => Promise<Response> | Response | Promise<never>) {
  const fetchMock = vi.fn<typeof fetch>(async (input) => {
    const path = String(input)
    if (path.endsWith('/magic-link')) return json(202)
    if (path.endsWith('/magic-link/verify')) return verify()
    if (path.endsWith('/auth/me')) return json(401)
    return json(404)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const verifyCalls = (fetchMock: ReturnType<typeof api>) =>
  fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/magic-link/verify'))

async function openCodeScreen(ui = <LoginPage authenticate={accept} onSignedIn={vi.fn()} />) {
  render(ui)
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

function typeCode(code: string) {
  code
    .split('')
    .forEach((digit, index) => fireEvent.change(boxes()[index], { target: { value: digit } }))
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the code is sent once', () => {
  it('six digits and then the button send exactly one request', async () => {
    const fetchMock = api(() => new Promise<Response>(() => {}))
    await openCodeScreen()

    typeCode('123456')
    await waitFor(() => expect(verifyCalls(fetchMock)).toHaveLength(1))
    fireEvent.click(button('Iniciar sesión'))

    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(verifyCalls(fetchMock)).toHaveLength(1)
  })

  it('the boxes and the button are off while the code is checked', async () => {
    api(() => new Promise<Response>(() => {}))
    await openCodeScreen()

    typeCode('123456')

    await waitFor(() => expect(boxes()[0].disabled).toBe(true))
    expect(button('Iniciar sesión').disabled).toBe(true)
  })

  it('under StrictMode the code is still sent once', async () => {
    const fetchMock = api(() => new Promise<Response>(() => {}))
    await openCodeScreen(
      <StrictMode>
        <LoginPage authenticate={accept} onSignedIn={vi.fn()} />
      </StrictMode>,
    )

    typeCode('123456')

    await waitFor(() => expect(verifyCalls(fetchMock)).toHaveLength(1))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(verifyCalls(fetchMock)).toHaveLength(1)
  })
})

describe('each answer is shown as its own state', () => {
  it('410 shows only the expired screen, never the server message', async () => {
    api(() => json(410))
    await openCodeScreen()

    typeCode('123456')

    expect(
      await screen.findByRole('heading', { name: 'El código ha caducado.' }, SLOW),
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Pedir un código nuevo' })).toBeTruthy()
    expect(screen.queryByText(SERVER)).toBeNull()
  })

  it('400 shows the attempts left, clears the boxes and focuses the first one', async () => {
    api(() => json(400, { error: { code: 'invalid_code', attempts_left: 3 } }))
    await openCodeScreen()

    typeCode('000000')

    expect(
      await screen.findByText('Código incorrecto. Te quedan 3 intentos.', {}, SLOW),
    ).toBeTruthy()
    expect(boxes().every((box) => box.value === '')).toBe(true)
    await waitFor(() => expect(document.activeElement).toBe(boxes()[0]))
  })

  it('500 shows the server message', async () => {
    api(() => json(500))
    await openCodeScreen()

    typeCode('123456')

    expect(await screen.findByText(SERVER, {}, SLOW)).toBeTruthy()
  })

  it('403 shows the no-access state', async () => {
    api(() => json(403))
    await openCodeScreen()

    typeCode('123456')

    expect(
      await screen.findByRole('heading', { name: 'Esta cuenta no tiene acceso al panel' }, SLOW),
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Volver al inicio de sesión' })).toBeTruthy()
  })

  it('a network failure with a valid session goes on to the dashboard', async () => {
    const onSignedIn = vi.fn()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const path = String(input)
        if (path.endsWith('/magic-link')) return json(202)
        if (path.endsWith('/magic-link/verify')) throw new TypeError('Failed to fetch')
        if (path.endsWith('/auth/me')) return json(200, profile('owner'))
        return json(404)
      }),
    )
    await openCodeScreen(<LoginPage authenticate={accept} onSignedIn={onSignedIn} />)

    typeCode('123456')

    await waitFor(() => expect(onSignedIn).toHaveBeenCalledWith('/dashboard'), { timeout: 15_000 })
  }, 20_000)
})

describe('asking for a new code', () => {
  it('sends the same email again and shows the boxes empty', async () => {
    const fetchMock = api(() => json(410))
    await openCodeScreen()
    typeCode('123456')
    await screen.findByRole('heading', { name: 'El código ha caducado.' }, SLOW)

    fireEvent.click(button('Pedir un código nuevo'))

    await waitFor(() => {
      const requests = fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/magic-link'))
      expect(requests).toHaveLength(2)
    })
    const [, init] = fetchMock.mock.calls.filter(([url]) =>
      String(url).endsWith('/magic-link'),
    )[1] as unknown as [string, RequestInit]
    expect(JSON.parse(init.body as string).email).toBe('ana@praza.es')
    expect(
      await screen.findByText(
        'Te hemos enviado un código y un enlace. Introduce el código o pulsa el enlace.',
        {},
        SLOW,
      ),
    ).toBeTruthy()
    expect(boxes().every((box) => box.value === '')).toBe(true)
  })
})
