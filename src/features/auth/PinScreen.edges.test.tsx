// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { PinScreen } from './PinScreen'
import { TEXT_ACTION } from './controls'
import type { RememberedDevice } from './device'

const DEVICE: RememberedDevice = {
  name: 'Tablet barra · consola',
  initials: 'MR',
  displayName: 'Marta Ruiz',
  emailMasked: 'm***@praza.es',
  lockedUntil: null,
}

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })
const press = (...keys: string[]) => keys.forEach((k) => fireEvent.keyDown(document, { key: k }))
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement
const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })

function holdPin() {
  let answer: (response: Response) => void = () => {}
  const fetchMock = vi.fn<typeof fetch>(
    () => new Promise<Response>((resolve) => (answer = resolve)),
  )
  vi.stubGlobal('fetch', fetchMock)
  return { fetchMock, answer: (response: Response) => answer(response) }
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('PinScreen while leaving', () => {
  it('turns "Olvidar este dispositivo" off too', () => {
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} />)

    fireEvent.click(button('Usar correo y contraseña'))

    expect(button('Olvidar este dispositivo').disabled).toBe(true)
    fireEvent.click(button('Olvidar este dispositivo'))
    expect(screen.queryByText('¿Olvidar este dispositivo?')).toBeNull()
  })

  it('stays usable when the page does not take the change', () => {
    const onEmail = vi.fn(() => false)
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={onEmail} />)

    fireEvent.click(button('Usar correo y contraseña'))

    expect(onEmail).toHaveBeenCalledTimes(1)
    expect(button('1').disabled).toBe(false)
    expect(button('Usar correo y contraseña').disabled).toBe(false)
    fireEvent.click(button('Usar correo y contraseña'))
    expect(onEmail).toHaveBeenCalledTimes(2)
  })

  it('still tells the page the device is gone when the answer comes late', async () => {
    const held = holdPin()
    const onDeviceGone = vi.fn()
    const onNotify = vi.fn()
    render(
      <PinScreen
        device={DEVICE}
        onSignedIn={vi.fn()}
        onEmail={vi.fn()}
        onDeviceGone={onDeviceGone}
        onNotify={onNotify}
      />,
    )
    press('1', '2', '3', '4')
    await waitFor(() => expect(held.fetchMock).toHaveBeenCalledTimes(1))

    fireEvent.click(button('Usar correo y contraseña'))
    held.answer(json(401, { error: { code: 'device_revoked' } }))

    await waitFor(() => expect(onDeviceGone).toHaveBeenCalledTimes(1))
    expect(onNotify).not.toHaveBeenCalled()
  })

  it('still tells the page about a lock when the answer comes late', async () => {
    const held = holdPin()
    const onLocked = vi.fn()
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} onLocked={onLocked} />)
    press('1', '2', '3', '4')
    await waitFor(() => expect(held.fetchMock).toHaveBeenCalledTimes(1))

    fireEvent.click(button('Usar correo y contraseña'))
    held.answer(json(423, {}))

    await waitFor(() => expect(onLocked).toHaveBeenCalledWith(null))
  })
})

describe('PinScreen locks', () => {
  it('opens locked from a lock with no end time that the page kept', () => {
    render(
      <PinScreen
        device={DEVICE}
        onSignedIn={vi.fn()}
        onEmail={vi.fn()}
        initialLock={{ until: null }}
      />,
    )

    expect(screen.getByText('Acceso bloqueado · código 423')).toBeTruthy()
    expect(button('1').disabled).toBe(true)
  })

  it('opens unlocked when the lock the page kept has already ended', () => {
    render(
      <PinScreen
        device={DEVICE}
        onSignedIn={vi.fn()}
        onEmail={vi.fn()}
        initialLock={{ until: new Date(Date.now() - 1000) }}
      />,
    )

    expect(button('1').disabled).toBe(false)
  })

  it('keeps a lock that is further away than a timer can wait, and lifts it on time', async () => {
    vi.useFakeTimers()
    const DAY = 24 * 3600 * 1000
    const until = new Date(Date.now() + 40 * DAY)
    render(
      <PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} initialLock={{ until }} />,
    )

    await advance(30 * DAY)
    expect(screen.getByText('Acceso bloqueado · código 423')).toBeTruthy()

    await advance(10 * DAY + 1)
    expect(screen.queryByText('Acceso bloqueado · código 423')).toBeNull()
    expect(button('1').disabled).toBe(false)
  })

  it('does not take focus from a link the visitor moved to while it waited', async () => {
    vi.useFakeTimers()
    const until = new Date(Date.now() + 5000)
    render(
      <PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} initialLock={{ until }} />,
    )
    const link = button('Olvidar este dispositivo')
    link.focus()

    await advance(5000)

    expect(button('1').disabled).toBe(false)
    expect(document.activeElement).toBe(link)
  })
})

describe('PinScreen after a wrong PIN', () => {
  it('lets each key say the last PIN was wrong, since the keys are what has focus', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () =>
        json(401, { error: { code: 'wrong_pin', attempts_left: 2 } }),
      ),
    )
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} />)

    press('0', '0', '0', '0')

    await waitFor(() => expect(button('1').getAttribute('aria-describedby')).toBe('pin-wrong'))
    expect(button('Borrar').getAttribute('aria-describedby')).toBe('pin-wrong')
  })
})

describe('shared link class', () => {
  it('shows no hover or press on a disabled link, and looks disabled', () => {
    expect(TEXT_ACTION).toMatch(/enabled:hover:bg-ink/)
    expect(TEXT_ACTION).toMatch(/enabled:active:bg-ink/)
    expect(TEXT_ACTION).not.toMatch(/(^|\s)(hover|active):/)
    expect(TEXT_ACTION).toMatch(/disabled:opacity-40/)
    expect(TEXT_ACTION).toMatch(/disabled:cursor-not-allowed/)
  })
})
