// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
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
const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('PinScreen timed states', () => {
  it('counts a rate limit down by the second, and gives the keypad back', async () => {
    vi.useFakeTimers()
    answer(json(429, undefined, { 'Retry-After': '2' }))
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} />)

    press('1', '2', '3', '4')
    await advance(0)
    expect(screen.getByText(/Vuelve a intentarlo en 2 s\./)).toBeTruthy()
    expect(key('1').disabled).toBe(true)

    await advance(1000)
    expect(screen.getByText(/Vuelve a intentarlo en 1 s\./)).toBeTruthy()

    await advance(1000)
    expect(screen.queryByText(/Demasiados intentos/)).toBeNull()
    expect(key('1').disabled).toBe(false)
    expect(screen.getByRole('alert').textContent).toContain('Ya puedes introducir tu PIN')
  })

  it('tells the whole wait in the announcement, and does not change it on each tick', async () => {
    vi.useFakeTimers()
    answer(json(429, undefined, { 'Retry-After': '30' }))
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} />)

    press('1', '2', '3', '4')
    await advance(0)
    const first = screen.getByRole('alert').textContent
    await advance(3000)

    expect(first).toContain('30')
    expect(screen.getByRole('alert').textContent).toBe(first)
  })

  it('lifts a lock when its time passes, and gives the keypad back', async () => {
    vi.useFakeTimers()
    const lockedUntil = new Date(Date.now() + 5000)
    render(<PinScreen device={{ ...DEVICE, lockedUntil }} onSignedIn={vi.fn()} onEmail={vi.fn()} />)
    expect(screen.getByText('Acceso bloqueado · código 423')).toBeTruthy()

    await advance(4999)
    expect(key('1').disabled).toBe(true)
    await advance(1)

    expect(screen.queryByText('Acceso bloqueado · código 423')).toBeNull()
    expect(key('1').disabled).toBe(false)
  })

  it('keeps a lock with no end time until the visitor leaves', async () => {
    vi.useFakeTimers()
    answer(json(423, {}))
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} />)

    press('1', '2', '3', '4')
    await advance(0)
    await advance(24 * 3600 * 1000)

    expect(screen.getByText('Acceso bloqueado · código 423')).toBeTruthy()
  })

  it('unmounting while locked takes the lock timer away', async () => {
    vi.useFakeTimers()
    const lockedUntil = new Date(Date.now() + 60_000)
    const { unmount } = render(
      <PinScreen device={{ ...DEVICE, lockedUntil }} onSignedIn={vi.fn()} onEmail={vi.fn()} />,
    )
    await advance(0)
    const before = vi.getTimerCount()
    expect(before).toBeGreaterThan(0)

    unmount()

    expect(vi.getTimerCount()).toBe(before - 1)
  })
})

describe('PinScreen messages and keys', () => {
  it('clears the last message as soon as the next digit is typed', async () => {
    answer(json(401, { error: { code: 'wrong_pin' }, attempts_left: 2 }))
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} />)
    press('0', '0', '0', '0')
    await screen.findByText(/Te quedan 2 intentos/)

    press('1')

    expect(screen.queryByText(/Te quedan 2 intentos/)).toBeNull()
  })

  it('ignores a key that is held down', () => {
    const fetchMock = answer(json(200, {}))
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} />)

    for (let i = 0; i < 4; i += 1) fireEvent.keyDown(document, { key: '1', repeat: true })

    expect(screen.getByText('0 de 4 dígitos introducidos')).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('shows no hover or press style on a key that is off', () => {
    render(
      <PinScreen
        device={{ ...DEVICE, lockedUntil: new Date(Date.now() + 3600_000) }}
        onSignedIn={vi.fn()}
        onEmail={vi.fn()}
      />,
    )

    for (const name of ['1', 'Borrar']) {
      expect(key(name).className).not.toMatch(/(^|\s)(hover|active):/)
      expect(key(name).className).toMatch(/enabled:hover:/)
      expect(key(name).className).toMatch(/enabled:active:/)
    }
  })

  it('gives each reason for a disabled key its own message id', async () => {
    answer(json(429, undefined, { 'Retry-After': '30' }))
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} />)

    press('1', '2', '3', '4')
    await screen.findByText(/Vuelve a intentarlo/)

    const id = key('1').getAttribute('aria-describedby') as string
    expect(document.querySelectorAll(`[id="${id}"]`)).toHaveLength(1)
    expect(document.getElementById(id)?.textContent).toContain('Vuelve a intentarlo')
  })
})

describe('PinScreen forget view', () => {
  const openForget = () => fireEvent.click(key('Olvidar este dispositivo'))

  it.each([401, 404])('counts a %i answer as a device that is already gone', async (status) => {
    answer(new Response(null, { status }))
    const onGone = vi.fn()
    const onEmail = vi.fn()
    render(
      <PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={onEmail} onDeviceGone={onGone} />,
    )
    openForget()

    fireEvent.click(key('Olvidar dispositivo'))

    await vi.waitFor(() => expect(onEmail).toHaveBeenCalledTimes(1))
    expect(onGone).toHaveBeenCalledTimes(1)
  })

  it('shows that it is working, and cannot be cancelled meanwhile', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(() => new Promise<Response>(() => {})),
    )
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} />)
    openForget()

    fireEvent.click(key('Olvidar dispositivo'))

    expect(await screen.findByText('Olvidando dispositivo…')).toBeTruthy()
    expect(key('Cancelar').disabled).toBe(true)
  })

  it('gives focus back to the button after a refusal, and keeps its alert region standing', async () => {
    answer(json(500))
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} />)
    openForget()
    expect(screen.getByRole('alert').textContent).toBe('')

    fireEvent.click(key('Olvidar dispositivo'))

    await screen.findByText(/No pudimos olvidar este dispositivo/)
    await vi.waitFor(() => expect(document.activeElement).toBe(key('Olvidar dispositivo')))
  })
})
