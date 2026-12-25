// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { PairRoute } from './PairRoute'
import { DISPLAY_ROUTE, LOGIN_ROUTE, PAIR_ROUTE } from './routes'

const PAIR_PATH = '/api/v1/devices/pair'
const PAIRED = { device: { id: 'd-1', name: 'Tablet terraza', kind: 'console_tablet' } }
const UNAVAILABLE = 'No pudimos conectar con el servidor. Inténtalo de nuevo en unos minutos.'
const SERVER_ERROR = 'Algo ha ido mal en el servidor. Inténtalo de nuevo en unos minutos.'

const json = (status: number, body?: unknown, headers?: Record<string, string>) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers })

// Answers each pairing call with what the test gives; a throw is a lost connection. Records
// the code sent in each call's body.
function stubPair(
  answer: (code: string) => Response | Promise<Response> = () => json(201, PAIRED),
) {
  const codes: string[] = []
  const fetchMock = vi.fn(async (path: string, init: RequestInit = {}) => {
    if (path !== PAIR_PATH) return json(404)
    const { code } = JSON.parse(String(init.body)) as { code: string }
    codes.push(code)
    return answer(code)
  })
  vi.stubGlobal('fetch', fetchMock)
  return { codes, fetchMock }
}

function renderPair() {
  const router = createMemoryRouter(
    [
      { path: PAIR_ROUTE, element: <PairRoute /> },
      { path: LOGIN_ROUTE, element: <p>Pantalla de acceso</p> },
      { path: DISPLAY_ROUTE, element: <p>Pantalla de recogida</p> },
    ],
    { initialEntries: [PAIR_ROUTE] },
  )
  render(<RouterProvider router={router} />)
  return router
}

// Taps the on-screen keys for each digit.
function tap(digits: string) {
  for (const digit of digits) fireEvent.click(screen.getByRole('button', { name: digit }))
}

const entered = (count: number) => screen.findByText(`${count} de 6 dígitos introducidos`)

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('the pairing screen at /pair', () => {
  it('asks for the code with its heading focused and six empty boxes', async () => {
    stubPair()
    renderPair()

    const heading = await screen.findByRole('heading', {
      level: 1,
      name: 'Escribe el código del panel',
    })
    expect(document.activeElement).toBe(heading)
    expect(screen.getByText('Caduca a los 10 minutos.', { exact: false })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Código de vinculación' }).textContent).toBe('')
  })

  it('sends a tapped code once and then shows the paired tablet', async () => {
    const { codes } = stubPair()
    renderPair()

    tap('482917')

    expect(await screen.findByRole('heading', { level: 1, name: 'Tablet vinculada' })).toBeTruthy()
    expect(screen.getByText('Tablet terraza')).toBeTruthy()
    expect(codes).toEqual(['482917'])
  })

  it('has its own theme button in the band, before and after pairing', async () => {
    stubPair()
    renderPair()
    const themeButton = () =>
      within(screen.getByRole('complementary')).getByRole('button', { name: /Activar modo/ })
    expect(themeButton()).toBeTruthy()

    tap('482917')

    await screen.findByRole('heading', { level: 1, name: 'Tablet vinculada' })
    expect(themeButton()).toBeTruthy()
  })

  it('sends the paired tablet on to the login route', async () => {
    stubPair()
    const router = renderPair()
    tap('482917')

    fireEvent.click(await screen.findByRole('link', { name: 'Empezar' }))

    expect(router.state.location.pathname).toBe(LOGIN_ROUTE)
  })

  it('does not send a code before the sixth digit', async () => {
    const { codes } = stubPair()
    renderPair()

    tap('48291')

    expect(await entered(5)).toBeTruthy()
    expect(codes).toEqual([])
  })

  it('takes digits from the physical keyboard and clears the last one with Backspace', async () => {
    stubPair()
    renderPair()

    fireEvent.keyDown(document, { key: '4' })
    fireEvent.keyDown(document, { key: '8' })
    fireEvent.keyDown(document, { key: 'Backspace' })

    expect(await entered(1)).toBeTruthy()
  })

  it('clears the last digit with the on-screen Borrar key', async () => {
    stubPair()
    renderPair()

    tap('12')
    fireEvent.click(screen.getByRole('button', { name: 'Borrar' }))

    expect(await entered(1)).toBeTruthy()
  })

  it('sends a pasted code, with the spaces taken out', async () => {
    const { codes } = stubPair()
    renderPair()

    fireEvent.paste(document, { clipboardData: { getData: () => '482 917' } })

    expect(await screen.findByRole('heading', { name: 'Tablet vinculada' })).toBeTruthy()
    expect(codes).toEqual(['482917'])
  })

  it('sends only the first six digits of a longer paste', async () => {
    const { codes } = stubPair()
    renderPair()

    fireEvent.paste(document, { clipboardData: { getData: () => '4829171' } })

    expect(await screen.findByRole('heading', { name: 'Tablet vinculada' })).toBeTruthy()
    expect(codes).toEqual(['482917'])
  })

  it('fills the boxes with a paste shorter than six digits, and sends nothing yet', async () => {
    const { codes } = stubPair()
    renderPair()

    fireEvent.paste(document, { clipboardData: { getData: () => '482' } })

    expect(await entered(3)).toBeTruthy()
    expect(codes).toEqual([])
  })

  it('ignores a paste that carries no clipboard data', async () => {
    const { codes } = stubPair()
    renderPair()

    fireEvent.paste(document)

    expect(await entered(0)).toBeTruthy()
    expect(codes).toEqual([])
  })

  it('ignores a paste with no digits', async () => {
    const { codes } = stubPair()
    renderPair()

    fireEvent.paste(document, { clipboardData: { getData: () => 'abc' } })

    expect(await entered(0)).toBeTruthy()
    expect(codes).toEqual([])
  })

  it('turns a refused code (400) into the invalid-code message, empties the boxes and shows no server text', async () => {
    stubPair(() => json(400, { error: { code: 'invalid_code', message: 'TEXTO-DEL-SERVIDOR' } }))
    renderPair()

    tap('000000')

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toBe(
      'Código no válido. Revisa los seis dígitos del panel.',
    )
    expect(screen.queryByText('TEXTO-DEL-SERVIDOR', { exact: false })).toBeNull()
    expect(await entered(0)).toBeTruthy()
  })

  it('says an expired or used code (410) has to be replaced, and offers to try again', async () => {
    const { codes } = stubPair(() => json(410, { error: { code: 'code_expired' } }))
    renderPair()

    tap('111111')
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain('caducado o ya se ha usado')

    fireEvent.click(screen.getByRole('button', { name: 'Intentar de nuevo' }))
    expect(screen.queryByRole('alert')).toBeNull()

    tap('222222')
    await waitFor(() => expect(codes).toEqual(['111111', '222222']))
  })

  it('counts down a rate limit (429) and opens the keys again when it ends', async () => {
    stubPair(() => json(429, { error: { code: 'rate_limited' } }, { 'Retry-After': '2' }))
    renderPair()

    tap('123456')

    const timer = await screen.findByRole('timer')
    expect(timer.textContent).toBe('Demasiados intentos. Vuelve a intentarlo en 2 s.')
    expect(screen.getByRole('button', { name: '1' }).hasAttribute('disabled')).toBe(true)

    await waitFor(() =>
      expect(screen.getByRole('timer').textContent).toBe(
        'Demasiados intentos. Vuelve a intentarlo en 1 s.',
      ),
    )
    await waitFor(() =>
      expect(screen.getByRole('button', { name: '1' }).hasAttribute('disabled')).toBe(false),
    )
  }, 10_000)

  it('says the server cannot be reached after a lost connection, and keeps the keys on', async () => {
    stubPair(() => {
      throw new TypeError('Failed to fetch')
    })
    renderPair()

    tap('123456')

    expect((await screen.findByRole('alert')).textContent).toBe(UNAVAILABLE)
    expect(screen.getByRole('button', { name: '1' }).hasAttribute('disabled')).toBe(false)
  })

  it('says something went wrong on the server for a server error, with no server text', async () => {
    stubPair(() => json(500, { error: { message: 'TEXTO-DEL-SERVIDOR' } }))
    renderPair()

    tap('123456')

    expect((await screen.findByRole('alert')).textContent).toBe(SERVER_ERROR)
    expect(screen.queryByText('TEXTO-DEL-SERVIDOR', { exact: false })).toBeNull()
  })

  it('shows Vinculando while the code is checked, and ignores keys until the answer comes', async () => {
    let answer: (response: Response) => void = () => {}
    const { codes } = stubPair(() => new Promise<Response>((resolve) => (answer = resolve)))
    renderPair()

    tap('482917')
    expect(await screen.findByText('Vinculando…')).toBeTruthy()
    expect(screen.getByRole('button', { name: '1' }).hasAttribute('disabled')).toBe(true)

    fireEvent.keyDown(document, { key: '1' })
    answer(json(201, PAIRED))

    expect(await screen.findByRole('heading', { name: 'Tablet vinculada' })).toBeTruthy()
    expect(codes).toEqual(['482917'])
  })

  it('ignores a paste while a code is being checked', async () => {
    let answer: (response: Response) => void = () => {}
    const { codes } = stubPair(() => new Promise<Response>((resolve) => (answer = resolve)))
    renderPair()

    tap('482917')
    await screen.findByText('Vinculando…')
    fireEvent.paste(document, { clipboardData: { getData: () => '111111' } })

    answer(json(201, PAIRED))
    expect(await screen.findByRole('heading', { name: 'Tablet vinculada' })).toBeTruthy()
    expect(codes).toEqual(['482917'])
  })

  it('keeps the code out of storage, the address and the console', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    stubPair()
    const router = renderPair()

    tap('482917')
    await screen.findByRole('heading', { name: 'Tablet vinculada' })

    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
    expect(router.state.location.search).toBe('')
    expect(router.state.location.pathname).toBe(PAIR_ROUTE)
    for (const spy of [log, error, warn]) {
      expect(JSON.stringify(spy.mock.calls)).not.toContain('482917')
    }
  })
})

describe('opening the pairing link', () => {
  afterEach(() => window.history.replaceState(null, '', '/'))

  it('sends the code of the fragment at once and pairs the tablet', async () => {
    const { codes } = stubPair()
    window.history.replaceState(null, '', '/pair#code=482917')

    renderPair()

    expect(await screen.findByText('Tablet terraza')).toBeTruthy()
    expect(codes).toEqual(['482917'])
  })

  it('takes a paired TV straight to its board', async () => {
    stubPair(() => json(201, { device: { id: 'd-2', name: 'TV salón', kind: 'display_screen' } }))
    window.history.replaceState(null, '', '/pair#code=482917')

    const router = renderPair()

    expect(await screen.findByText('Pantalla de recogida')).toBeTruthy()
    expect(router.state.location.pathname).toBe(DISPLAY_ROUTE)
    expect(screen.queryByText('Tablet vinculada')).toBeNull()
  })

  it('takes the code out of the address before anything else', async () => {
    stubPair()
    window.history.replaceState(null, '', '/pair#code=482917')

    renderPair()

    expect(window.location.hash).toBe('')
    await screen.findByText('Tablet terraza')
  })

  it('sends nothing for a fragment that is not a six digit code, and cleans it too', async () => {
    const { fetchMock } = stubPair()
    window.history.replaceState(null, '', '/pair#code=12ab')

    renderPair()

    expect(await entered(0)).toBeTruthy()
    expect(window.location.hash).toBe('')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('shows the usual refusal when the code of the link has expired', async () => {
    stubPair(() => json(410))
    window.history.replaceState(null, '', '/pair#code=482917')

    renderPair()

    expect(await screen.findByRole('alert')).toBeTruthy()
  })
})
