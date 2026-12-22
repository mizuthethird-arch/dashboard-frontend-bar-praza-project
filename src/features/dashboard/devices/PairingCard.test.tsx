// @vitest-environment jsdom
import { createRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { PairingCard } from './PairingCard'

type Call = { path: string; init: RequestInit }

// Answers every call with the response the test gives, and records the calls.
function stubApi(answer: () => Response) {
  const calls: Call[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init: RequestInit = {}) => {
      calls.push({ path, init })
      return answer()
    }),
  )
  return calls
}

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

// Lets the pending request finish; the timers that are faked do not run here.
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

function renderCard() {
  const onSessionEnded = vi.fn()
  render(<PairingCard nameRef={createRef<HTMLInputElement>()} onSessionEnded={onSessionEnded} />)
  return { onSessionEnded }
}

async function typeAndGenerate(name = 'Tablet terraza') {
  fireEvent.change(screen.getByLabelText('Nombre del dispositivo'), { target: { value: name } })
  fireEvent.click(screen.getByRole('button', { name: 'Generar código' }))
  await settle()
}

// Only the clock and the interval are faked: requests keep their real promises and timers.
function useFakeClock(now: string) {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
  vi.setSystemTime(new Date(now))
}

const NOW = '2026-11-29T10:00:00.000Z'
const inTenMinutes = () => new Date(Date.now() + 600_000).toISOString()

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the pairing link', () => {
  it('copies a link that carries the code in its fragment', async () => {
    useFakeClock(NOW)
    stubApi(() => json(201, { code: '482917', expires_at: inTenMinutes() }))
    const writeText = vi.fn(() => Promise.resolve())
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    renderCard()
    await typeAndGenerate()

    fireEvent.click(screen.getByRole('button', { name: 'Copiar enlace' }))
    await settle()

    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/pair#code=482917`)
    expect(screen.getByText('Enlace copiado')).toBeTruthy()
  })

  it('has no link button before a code exists or after it expired', async () => {
    useFakeClock(NOW)
    stubApi(() => json(201, { code: '482917', expires_at: inTenMinutes() }))
    renderCard()
    expect(screen.queryByRole('button', { name: 'Copiar enlace' })).toBeNull()
    await typeAndGenerate()

    act(() => {
      vi.advanceTimersByTime(600_000)
    })

    expect(screen.queryByRole('button', { name: 'Copiar enlace' })).toBeNull()
  })

  it('says so when the browser refuses to copy', async () => {
    useFakeClock(NOW)
    stubApi(() => json(201, { code: '482917', expires_at: inTenMinutes() }))
    vi.stubGlobal('navigator', { clipboard: { writeText: () => Promise.reject(new Error('no')) } })
    renderCard()
    await typeAndGenerate()

    fireEvent.click(screen.getByRole('button', { name: 'Copiar enlace' }))
    await settle()

    expect(screen.getByText('No se pudo copiar el enlace.')).toBeTruthy()
  })
})

describe('the pairing card', () => {
  it('counts the time left down every second', async () => {
    useFakeClock(NOW)
    stubApi(() => json(201, { code: '482917', expires_at: inTenMinutes() }))
    renderCard()

    await typeAndGenerate()
    expect(screen.getByText('Caduca en 10:00')).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByText('Caduca en 9:59')).toBeTruthy()
  })

  it('shows the code as expired, without its digits, when the time runs out', async () => {
    useFakeClock(NOW)
    stubApi(() => json(201, { code: '482917', expires_at: inTenMinutes() }))
    renderCard()
    await typeAndGenerate()

    act(() => {
      vi.advanceTimersByTime(600_000)
    })

    expect(screen.getByText('El código ha caducado. Pide uno nuevo.')).toBeTruthy()
    expect(screen.queryByText('482 917')).toBeNull()
    expect(screen.getByRole('button', { name: 'Código nuevo' })).toBeTruthy()
  })

  it('shows a code that expired before it arrived as expired at once', async () => {
    useFakeClock(NOW)
    stubApi(() =>
      json(201, { code: '482917', expires_at: new Date(Date.now() - 1000).toISOString() }),
    )
    renderCard()

    await typeAndGenerate()

    expect(screen.getByText('El código ha caducado. Pide uno nuevo.')).toBeTruthy()
    expect(screen.queryByText('482 917')).toBeNull()
  })

  it('announces that a code was created and that it expired', async () => {
    useFakeClock(NOW)
    stubApi(() => json(201, { code: '482917', expires_at: inTenMinutes() }))
    renderCard()

    await typeAndGenerate()
    expect(screen.getByRole('status').textContent).toBe('Código generado')
  })

  it('announces the expiry in the same status region', async () => {
    useFakeClock(NOW)
    stubApi(() =>
      json(201, { code: '482917', expires_at: new Date(Date.now() - 1000).toISOString() }),
    )
    renderCard()

    await typeAndGenerate()
    expect(screen.getByRole('status').textContent).toBe('El código ha caducado. Pide uno nuevo.')
  })

  it('sends the kind the visitor picked with the typed name', async () => {
    useFakeClock(NOW)
    const calls = stubApi(() => json(201, { code: '482917', expires_at: inTenMinutes() }))
    renderCard()

    fireEvent.change(screen.getByLabelText('Uso'), { target: { value: 'staff_phone' } })
    await typeAndGenerate('Móvil de Xoán')

    expect(JSON.parse(calls[0].init.body as string)).toEqual({
      kind: 'staff_phone',
      name: 'Móvil de Xoán',
    })
  })

  it('offers the TV as a use and asks for its code', async () => {
    useFakeClock(NOW)
    const calls = stubApi(() => json(201, { code: '482917', expires_at: inTenMinutes() }))
    renderCard()

    expect(screen.getByRole('option', { name: 'Pantalla TV' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Uso'), { target: { value: 'display_screen' } })
    await typeAndGenerate('TV salón')

    expect(JSON.parse(calls[0].init.body as string)).toEqual({
      kind: 'display_screen',
      name: 'TV salón',
    })
  })

  it('replaces the code with a new one from Código nuevo', async () => {
    useFakeClock(NOW)
    let next = '482917'
    const calls = stubApi(() => json(201, { code: next, expires_at: inTenMinutes() }))
    renderCard()
    await typeAndGenerate()

    next = '135790'
    fireEvent.click(screen.getByRole('button', { name: 'Código nuevo' }))
    await settle()

    expect(calls).toHaveLength(2)
    expect(screen.getByText('135 790')).toBeTruthy()
    expect(screen.queryByText('482 917')).toBeNull()
  })

  it('keeps the typed name when the request is refused for too many tries', async () => {
    useFakeClock(NOW)
    stubApi(() => json(429))
    renderCard()

    await typeAndGenerate('Tablet terraza')

    expect(screen.getByRole('alert').textContent).toBe(
      'Demasiados intentos. Vuelve a intentarlo más tarde.',
    )
    expect((screen.getByLabelText('Nombre del dispositivo') as HTMLInputElement).value).toBe(
      'Tablet terraza',
    )
  })

  it('hands the visitor to the session check when the request finds the session ended', async () => {
    useFakeClock(NOW)
    stubApi(() => json(401))
    const { onSessionEnded } = renderCard()

    await typeAndGenerate()

    expect(onSessionEnded).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
