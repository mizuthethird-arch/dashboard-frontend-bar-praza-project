// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { PinScreen, REVOKED_NOTICE } from './PinScreen'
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

function answerPin(response: Response) {
  const fetchMock = vi.fn<typeof fetch>(async () => response)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function typePin(pin: string) {
  for (const digit of pin) fireEvent.click(screen.getByRole('button', { name: digit }))
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('PinScreen', () => {
  it('draws the design heading, the four boxes and the keypad', () => {
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} />)

    expect(screen.getByRole('heading', { name: 'Bienvenido de nuevo' })).toBeTruthy()
    expect(screen.getByText('Introduce tu PIN de 4 dígitos.')).toBeTruthy()
    expect(screen.getByRole('group', { name: 'PIN' }).children).toHaveLength(4)
    expect(screen.getByRole('button', { name: '0' })).toBeTruthy()
    expect(screen.getByRole('button', { name: '¿Olvidaste el PIN?' })).toBeTruthy()
  })

  it('sends the visitor to the email form from the links', () => {
    const onEmail = vi.fn()
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={onEmail} />)

    fireEvent.click(screen.getByRole('button', { name: 'Usar correo y contraseña' }))

    expect(onEmail).toHaveBeenCalledTimes(1)
  })

  it('sends the PIN as soon as the fourth digit is typed, and signs in on success', async () => {
    const fetchMock = answerPin(json(200, {}))
    const onSignedIn = vi.fn()
    render(<PinScreen device={DEVICE} onSignedIn={onSignedIn} onEmail={vi.fn()} />)

    typePin('1234')

    await waitFor(() => expect(onSignedIn).toHaveBeenCalledTimes(1))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(JSON.parse(fetchMock.mock.calls[0][1]?.body as string)).toEqual({ pin: '1234' })
  })

  it('says how many attempts are left after a wrong PIN, singular for one', async () => {
    answerPin(json(401, { error: { code: 'wrong_pin' }, attempts_left: 1 }))
    const onNotify = vi.fn()
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} onNotify={onNotify} />)

    typePin('0000')

    await waitFor(() =>
      expect(onNotify).toHaveBeenCalledWith(
        'PIN incorrecto. Te queda 1 intento antes de bloquear el acceso.',
      ),
    )
  })

  it('locks the keypad and shows the time in Madrid after a lock', async () => {
    answerPin(json(423, { locked_until: '2026-11-08T09:30:00.000Z' }))
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} />)

    typePin('0000')

    expect(await screen.findByText('Acceso bloqueado · código 423')).toBeTruthy()
    expect(screen.getByText(/10:30/)).toBeTruthy()
    expect((screen.getByRole('button', { name: '1' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('sends a revoked device to the email form with the notice', async () => {
    answerPin(json(401, { error: { code: 'device_revoked' } }))
    const onEmail = vi.fn()
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={onEmail} />)

    typePin('1234')

    await waitFor(() => expect(onEmail).toHaveBeenCalledWith(REVOKED_NOTICE))
  })

  it('asks before forgetting the device, and only then deletes it', async () => {
    const fetchMock = answerPin(new Response(null, { status: 204 }))
    const onEmail = vi.fn()
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={onEmail} />)

    fireEvent.click(screen.getByRole('button', { name: 'Olvidar este dispositivo' }))
    expect(screen.getByText('¿Olvidar este dispositivo?')).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Olvidar dispositivo' }))

    await waitFor(() => expect(onEmail).toHaveBeenCalledWith())
    expect(fetchMock.mock.calls[0][1]?.method).toBe('DELETE')
  })

  it('shows the attempts left in the plural while several tries remain', async () => {
    answerPin(json(401, { error: { code: 'wrong_pin' }, attempts_left: 3 }))
    const onNotify = vi.fn()
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} onNotify={onNotify} />)

    typePin('0000')

    await waitFor(() =>
      expect(onNotify).toHaveBeenCalledWith(
        'PIN incorrecto. Te quedan 3 intentos antes de bloquear el acceso.',
      ),
    )
  })

  it('starts the next attempt from empty after a wrong PIN', async () => {
    const fetchMock = vi.fn<typeof fetch>()
    fetchMock
      .mockResolvedValueOnce(json(401, { error: { code: 'wrong_pin' }, attempts_left: 2 }))
      .mockResolvedValueOnce(json(200, {}))
    vi.stubGlobal('fetch', fetchMock)
    const onSignedIn = vi.fn()
    render(<PinScreen device={DEVICE} onSignedIn={onSignedIn} onEmail={vi.fn()} />)

    typePin('0000')
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    await waitFor(() =>
      expect((screen.getByRole('button', { name: '1' }) as HTMLButtonElement).disabled).toBe(false),
    )
    typePin('5678')

    await waitFor(() => expect(onSignedIn).toHaveBeenCalledTimes(1))
    expect(JSON.parse(fetchMock.mock.calls[1][1]?.body as string)).toEqual({ pin: '5678' })
  })

  it('ignores presses past the fourth digit, so the PIN is sent once', async () => {
    const fetchMock = answerPin(json(200, {}))
    const onSignedIn = vi.fn()
    render(<PinScreen device={DEVICE} onSignedIn={onSignedIn} onEmail={vi.fn()} />)

    typePin('12345')

    await waitFor(() => expect(onSignedIn).toHaveBeenCalledTimes(1))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(JSON.parse(fetchMock.mock.calls[0][1]?.body as string)).toEqual({ pin: '1234' })
  })

  it('the backspace key removes the last digit, and does nothing when empty', async () => {
    const fetchMock = answerPin(json(200, {}))
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: 'Borrar' }))
    typePin('12')
    fireEvent.click(screen.getByRole('button', { name: 'Borrar' }))
    typePin('345')

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    expect(JSON.parse(fetchMock.mock.calls[0][1]?.body as string)).toEqual({ pin: '1345' })
  })

  it.each([
    [
      'the request fails',
      (): Response => {
        throw new TypeError('Failed to fetch')
      },
    ],
    ['the API answers 500', () => json(500)],
  ])('says the server cannot be reached when %s', async (_label, answer) => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () => answer()),
    )
    const onNotify = vi.fn()
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} onNotify={onNotify} />)

    typePin('1234')

    await waitFor(() =>
      expect(onNotify).toHaveBeenCalledWith(
        'No pudimos conectar con el servidor. Inténtalo de nuevo.',
      ),
    )
    expect((screen.getByRole('button', { name: '1' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('unmounting during the countdown leaves no timer behind', async () => {
    vi.useFakeTimers()
    answerPin(json(429, undefined, { 'Retry-After': '30' }))
    const { unmount } = render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} />)

    typePin('1234')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(screen.getByText(/Demasiados intentos/)).toBeTruthy()
    expect(vi.getTimerCount()).toBeGreaterThan(0)

    unmount()

    expect(vi.getTimerCount()).toBe(0)
  })

  it('opens locked when the device was locked earlier, with the time, and sends nothing', () => {
    const fetchMock = answerPin(json(200, {}))
    const lockedUntil = new Date(Date.now() + 60 * 60 * 1000)
    render(<PinScreen device={{ ...DEVICE, lockedUntil }} onSignedIn={vi.fn()} onEmail={vi.fn()} />)

    expect(screen.getByText('Acceso bloqueado · código 423')).toBeTruthy()
    expect(screen.getByText(/Podrás volver a intentarlo a las/)).toBeTruthy()
    expect((screen.getByRole('button', { name: '1' }) as HTMLButtonElement).disabled).toBe(true)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('a device whose lock has already passed opens unlocked', () => {
    render(
      <PinScreen
        device={{ ...DEVICE, lockedUntil: new Date(Date.now() - 1000) }}
        onSignedIn={vi.fn()}
        onEmail={vi.fn()}
      />,
    )

    expect(screen.queryByText('Acceso bloqueado · código 423')).toBeNull()
    expect((screen.getByRole('button', { name: '1' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('a lock with no usable time says it is locked and shows no time', async () => {
    answerPin(json(423, {}))
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} />)

    typePin('0000')

    expect(await screen.findByText('Acceso bloqueado · código 423')).toBeTruthy()
    expect(screen.queryByText(/Podrás volver a intentarlo/)).toBeNull()
  })

  it.each(['Volver', '¿Olvidaste el PIN?'])('"%s" goes to the email form', (name) => {
    const onEmail = vi.fn()
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={onEmail} />)

    fireEvent.click(screen.getByRole('button', { name }))

    expect(onEmail).toHaveBeenCalledTimes(1)
    expect(onEmail).toHaveBeenCalledWith()
  })

  it('Cancelar keeps the device, and a forget that the API refuses stays on the forget view', async () => {
    const fetchMock = answerPin(json(500))
    const onEmail = vi.fn()
    const onNotify = vi.fn()
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={onEmail} onNotify={onNotify} />)

    fireEvent.click(screen.getByRole('button', { name: 'Olvidar este dispositivo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.getByRole('heading', { name: 'Bienvenido de nuevo' })).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Olvidar este dispositivo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Olvidar dispositivo' }))

    await waitFor(() => expect(onNotify).toHaveBeenCalled())
    expect(screen.getByRole('heading', { name: '¿Olvidar este dispositivo?' })).toBeTruthy()
    expect(onEmail).not.toHaveBeenCalled()
    expect(fetchMock.mock.calls[0][1]?.method).toBe('DELETE')
  })
})
