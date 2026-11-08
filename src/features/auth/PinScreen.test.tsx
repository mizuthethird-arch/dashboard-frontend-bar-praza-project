// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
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
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} />)

    typePin('0000')

    expect(await screen.findByText(/Te queda 1 intento antes de bloquear/)).toBeTruthy()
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
})
