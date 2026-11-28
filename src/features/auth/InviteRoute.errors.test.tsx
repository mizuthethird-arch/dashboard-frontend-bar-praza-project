// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import {
  acceptCalls,
  answer,
  completeSteps,
  enterPassword,
  enterPin,
  json,
  LOGIN_BODY,
  openInvite,
} from '../../test/invite-harness'

const PASSWORD = 'Pulpo-a-feira-2026'

const RATE_LIMIT = 'Demasiados intentos. Espera unos minutos.'
const SERVER = 'Algo ha ido mal en el servidor. Inténtalo de nuevo en unos minutos.'
const UNAVAILABLE = 'No pudimos conectar con el servidor. Inténtalo de nuevo en unos minutos.'

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

describe('the invitation route errors', () => {
  it('returns to the password step with the reasons when the password is weak', async () => {
    answer(
      json(422, {
        error: { code: 'weak_password', message: 'x', reasons: ['too_common', 'same_as_email'] },
      }),
    )
    openInvite()
    await completeSteps(PASSWORD)

    expect(await screen.findByRole('heading', { name: 'Crea tu contraseña' })).toBeTruthy()
    const reasons = screen.getByRole('alert')
    expect(reasons.textContent).toContain('Esa contraseña es demasiado común.')
    expect(reasons.textContent).toContain('La contraseña no puede ser tu correo.')
    expect((screen.getByLabelText('Contraseña nueva') as HTMLInputElement).value).toBe('')
  })

  it('keeps the visitor on the form with a retry after the connection fails', async () => {
    const fetchMock = answer(async () =>
      acceptCalls(fetchMock).length === 1
        ? Promise.reject(new TypeError('Failed to fetch'))
        : json(200, LOGIN_BODY),
    )
    openInvite()
    await completeSteps(PASSWORD)
    await screen.findByText(UNAVAILABLE)
    enterPin()

    expect(await screen.findByRole('heading', { name: 'Todo listo, Iria Pereira' })).toBeTruthy()
    const [, retry] = acceptCalls(fetchMock)[1]
    expect(JSON.parse(String(retry?.body)).password).toBe('Pulpo-a-feira-2026')
  })

  it('stays on the PIN step with the reasons when the PIN is weak', async () => {
    answer(json(422, { error: { code: 'weak_pin', message: 'x', reasons: ['sequential'] } }))
    openInvite()
    await completeSteps(PASSWORD)

    expect(await screen.findByText('Evita los números seguidos.')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Elige tu PIN' })).toBeTruthy()
  })

  it('takes a new PIN and keeps the password after a weak PIN', async () => {
    const fetchMock = answer(async () =>
      acceptCalls(fetchMock).length === 1
        ? json(422, { error: { code: 'weak_pin', message: 'x', reasons: ['repeated'] } })
        : json(200, LOGIN_BODY),
    )
    openInvite()
    await completeSteps(PASSWORD)
    await screen.findByText('Evita repetir el mismo número.')
    enterPin(['2', '4', '6', '8'])

    await waitFor(() => expect(acceptCalls(fetchMock)).toHaveLength(2))
    const [, first] = acceptCalls(fetchMock)[0]
    const [, second] = acceptCalls(fetchMock)[1]
    expect(JSON.parse(String(first?.body)).pin).toBe('1357')
    expect(JSON.parse(String(second?.body))).toEqual({
      token: 'a'.repeat(43),
      password: 'Pulpo-a-feira-2026',
      pin: '2468',
      display_name: 'Iria Pereira',
    })
  })

  it('says the server is rate limiting in a message that is announced', async () => {
    answer(json(429, { error: { code: 'rate_limited', message: 'Too many requests' } }))
    openInvite()
    await completeSteps(PASSWORD)

    expect((await screen.findByRole('alert')).textContent).toBe(RATE_LIMIT)
  })

  it('says the server failed for a 500 and keeps the PIN screen', async () => {
    answer(json(500, { error: { code: 'internal', message: 'boom' } }))
    openInvite()
    await completeSteps(PASSWORD)

    expect((await screen.findByRole('alert')).textContent).toBe(SERVER)
    expect(screen.getByRole('heading', { name: 'Elige tu PIN' })).toBeTruthy()
  })

  it('lets the visitor close a message with its close button', async () => {
    answer(json(500, { error: { code: 'internal', message: 'boom' } }))
    openInvite()
    await completeSteps(PASSWORD)
    await screen.findByRole('alert')
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }))

    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  })

  it('says the server is unreachable when the request fails', async () => {
    answer(() => Promise.reject(new TypeError('Failed to fetch')))
    openInvite()
    await completeSteps(PASSWORD)

    expect((await screen.findByRole('alert')).textContent).toBe(UNAVAILABLE)
  })
})

describe('the PIN keypad', () => {
  it('takes digits from the keyboard and removes the last one with Backspace', async () => {
    const fetchMock = answer(json(200, LOGIN_BODY))
    openInvite()
    await enterPassword(PASSWORD)
    await screen.findByRole('heading', { name: 'Elige tu PIN' })

    for (const key of ['1', '9', '9']) fireEvent.keyDown(document, { key })
    fireEvent.keyDown(document, { key: 'Backspace' })
    for (const key of ['3', '5']) fireEvent.keyDown(document, { key })

    await waitFor(() => expect(acceptCalls(fetchMock)).toHaveLength(1))
    const [, init] = acceptCalls(fetchMock)[0]
    expect(JSON.parse(String(init?.body)).pin).toBe('1935')
  })

  it('ignores keys with a modifier held and letters', async () => {
    const fetchMock = answer(json(200, LOGIN_BODY))
    openInvite()
    await enterPassword(PASSWORD)
    await screen.findByRole('heading', { name: 'Elige tu PIN' })

    fireEvent.keyDown(document, { key: '1', ctrlKey: true })
    fireEvent.keyDown(document, { key: '2', metaKey: true })
    fireEvent.keyDown(document, { key: '3', altKey: true })
    fireEvent.keyDown(document, { key: 'a' })
    enterPin(['4', '6', '8', '9'])

    await waitFor(() => expect(acceptCalls(fetchMock)).toHaveLength(1))
    const [, init] = acceptCalls(fetchMock)[0]
    expect(JSON.parse(String(init?.body)).pin).toBe('4689')
  })

  it('sends one request and locks the keys while the request is in flight', async () => {
    const fetchMock = answer(() => new Promise<Response>(() => {}))
    openInvite()
    await completeSteps(PASSWORD)
    await waitFor(() => expect(acceptCalls(fetchMock)).toHaveLength(1))

    expect(screen.getByRole('button', { name: '5' }).hasAttribute('disabled')).toBe(true)
    fireEvent.keyDown(document, { key: '2' })
    enterPin(['2', '4', '6', '8'])
    expect(acceptCalls(fetchMock)).toHaveLength(1)
  })

  it('has a Borrar key that removes the last digit', async () => {
    const fetchMock = answer(json(200, LOGIN_BODY))
    openInvite()
    await enterPassword(PASSWORD)
    await screen.findByRole('heading', { name: 'Elige tu PIN' })

    enterPin(['1', '3'])
    fireEvent.click(screen.getByRole('button', { name: 'Borrar' }))
    enterPin(['5', '7', '9'])

    await waitFor(() => expect(acceptCalls(fetchMock)).toHaveLength(1))
    const [, init] = acceptCalls(fetchMock)[0]
    expect(JSON.parse(String(init?.body)).pin).toBe('1579')
  })
})
