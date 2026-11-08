// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { PinScreen } from './PinScreen'
import type { RememberedDevice } from './device'

const DEVICE: RememberedDevice = {
  name: 'Tablet barra · consola',
  initials: 'MR',
  displayName: 'Marta Ruiz',
  emailMasked: 'm***@praza.es',
  lockedUntil: null,
}

const json = (status: number, body?: unknown, headers?: Record<string, string>) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers })

function answer(response: Response) {
  const fetchMock = vi.fn<typeof fetch>(async () => response)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const key = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement
const press = (...keys: string[]) => keys.forEach((k) => fireEvent.keyDown(document, { key: k }))
const renderPin = (device = DEVICE, onEmail = vi.fn()) =>
  render(<PinScreen device={device} onSignedIn={vi.fn()} onEmail={onEmail} />)

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('PinScreen keyboard entry', () => {
  it('takes the digits and Backspace from the physical keyboard', async () => {
    const fetchMock = answer(json(200, {}))
    renderPin()

    press('1', '2', 'Backspace', '3', '4', '5')

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    expect(JSON.parse(fetchMock.mock.calls[0][1]?.body as string)).toEqual({ pin: '1345' })
  })

  it('ignores letters, and digits typed with a modifier', () => {
    const fetchMock = answer(json(200, {}))
    renderPin()

    press('a', ' ', 'Enter')
    fireEvent.keyDown(document, { key: '1', ctrlKey: true })
    fireEvent.keyDown(document, { key: '2', metaKey: true })
    press('3', '4', '5')

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('ignores the keyboard while the device is locked', () => {
    const fetchMock = answer(json(200, {}))
    renderPin({ ...DEVICE, lockedUntil: new Date(Date.now() + 3600_000) })

    press('1', '2', '3', '4')

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('ignores the keyboard on the forget-device view', () => {
    const fetchMock = answer(json(200, {}))
    renderPin()
    fireEvent.click(key('Olvidar este dispositivo'))

    press('1', '2', '3', '4')

    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('PinScreen focus', () => {
  it('puts focus on the heading when it opens', () => {
    renderPin()

    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: 'Bienvenido de nuevo' }),
    )
  })

  it('moves focus to the new heading when the forget view opens and closes', () => {
    renderPin()

    fireEvent.click(key('Olvidar este dispositivo'))
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: '¿Olvidar este dispositivo?' }),
    )

    fireEvent.click(key('Cancelar'))
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: 'Bienvenido de nuevo' }),
    )
  })

  it('gives focus to the first key again after a wrong PIN', async () => {
    answer(json(401, { error: { code: 'wrong_pin' }, attempts_left: 2 }))
    renderPin()

    press('0', '0', '0', '0')

    await waitFor(() => expect(document.activeElement).toBe(key('1')))
  })
})

describe('PinScreen announcements', () => {
  it('keeps no live alert of its own while there is nothing to say: refusals go to the toast', () => {
    renderPin()

    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('announces a lock that is there when the screen opens', () => {
    renderPin({ ...DEVICE, lockedUntil: new Date(Date.now() + 3600_000) })

    expect(screen.getByRole('alert').textContent).toContain('Acceso bloqueado')
  })

  it('tells how many digits are entered', () => {
    renderPin()
    expect(screen.getByText('0 de 4 dígitos introducidos')).toBeTruthy()

    press('1', '2')

    expect(screen.getByText('2 de 4 dígitos introducidos')).toBeTruthy()
  })

  it('shows that the PIN is being checked, and keeps the keys off after a success', async () => {
    let finish: (response: Response) => void = () => {}
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(() => new Promise<Response>((resolve) => (finish = resolve))),
    )
    const onSignedIn = vi.fn()
    render(<PinScreen device={DEVICE} onSignedIn={onSignedIn} onEmail={vi.fn()} />)

    press('1', '2', '3', '4')

    expect(await screen.findByText('Comprobando PIN…')).toBeTruthy()
    const spinner = document.querySelector('[data-spinner]')
    expect(spinner?.classList.contains('animate-spin')).toBe(true)
    expect(spinner?.getAttribute('aria-hidden')).toBe('true')
    expect(screen.getByRole('group', { name: 'PIN' }).getAttribute('aria-busy')).toBe('true')

    finish(json(200, {}))
    await waitFor(() => expect(onSignedIn).toHaveBeenCalledTimes(1))
    expect(key('1').disabled).toBe(true)
  })

  it('shows the real seconds of a rate limit', async () => {
    answer(json(429, undefined, { 'Retry-After': '30' }))
    renderPin()

    press('1', '2', '3', '4')

    expect(
      await screen.findByText('Demasiados intentos. Vuelve a intentarlo en 30 s.'),
    ).toBeTruthy()
  })

  it('explains the disabled keys: they point at the message that disabled them', () => {
    renderPin({ ...DEVICE, lockedUntil: new Date(Date.now() + 3600_000) })

    const id = key('1').getAttribute('aria-describedby')

    expect(id).toBeTruthy()
    expect(document.getElementById(id as string)?.textContent).toContain('Acceso bloqueado')
    expect(key('Borrar').getAttribute('aria-describedby')).toBe(id)
  })
})

describe('PinScreen forgetting the device', () => {
  it('says so in the toast when the API refuses, and stays on the forget view', async () => {
    answer(json(500))
    const onNotify = vi.fn()
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} onNotify={onNotify} />)
    fireEvent.click(key('Olvidar este dispositivo'))

    fireEvent.click(key('Olvidar dispositivo'))

    await waitFor(() =>
      expect(onNotify).toHaveBeenCalledWith(
        'No pudimos olvidar este dispositivo. Inténtalo de nuevo.',
      ),
    )
    expect(screen.getByRole('heading', { name: '¿Olvidar este dispositivo?' })).toBeTruthy()
  })

  it('sends one request however many times the button is pressed', async () => {
    const fetchMock = answer(new Response(null, { status: 204 }))
    renderPin()
    fireEvent.click(key('Olvidar este dispositivo'))

    const forget = key('Olvidar dispositivo')
    fireEvent.click(forget)
    fireEvent.click(forget)

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
  })

  it('tells the route the device is gone, before leaving for the email form', async () => {
    answer(new Response(null, { status: 204 }))
    const onGone = vi.fn()
    const onEmail = vi.fn()
    render(
      <PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={onEmail} onDeviceGone={onGone} />,
    )
    fireEvent.click(key('Olvidar este dispositivo'))

    fireEvent.click(key('Olvidar dispositivo'))

    await waitFor(() => expect(onEmail).toHaveBeenCalledTimes(1))
    expect(onGone).toHaveBeenCalledTimes(1)
  })

  it('tells the route the device is gone when the API revokes it', async () => {
    answer(json(401, { error: { code: 'device_revoked' } }))
    const onGone = vi.fn()
    render(
      <PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} onDeviceGone={onGone} />,
    )

    press('1', '2', '3', '4')

    await waitFor(() => expect(onGone).toHaveBeenCalledTimes(1))
  })
})
