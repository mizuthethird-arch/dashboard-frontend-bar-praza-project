// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { PinScreen } from './PinScreen'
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

// A PIN call that stays open until the test answers it.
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
  vi.unstubAllGlobals()
})

describe('PinScreen once the visitor has chosen to leave', () => {
  it('turns its keys, keyboard and links off', () => {
    const fetchMock = vi.fn<typeof fetch>(async () => json(200, {}))
    vi.stubGlobal('fetch', fetchMock)
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} />)

    fireEvent.click(button('Usar correo y contraseña'))
    press('1', '2', '3', '4')

    expect(fetchMock).not.toHaveBeenCalled()
    expect(button('1').disabled).toBe(true)
    for (const name of ['Volver', '¿Olvidaste el PIN?', 'Usar correo y contraseña']) {
      expect(button(name).disabled).toBe(true)
    }
  })

  it('leaves only once, however many links are pressed', () => {
    const onEmail = vi.fn()
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={onEmail} />)

    fireEvent.click(button('Usar correo y contraseña'))
    fireEvent.click(button('Volver'))
    fireEvent.click(button('¿Olvidaste el PIN?'))

    expect(onEmail).toHaveBeenCalledTimes(1)
  })

  it('ignores a wrong-PIN answer that arrives after it left', async () => {
    const held = holdPin()
    const onNotify = vi.fn()
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} onNotify={onNotify} />)
    press('1', '2', '3', '4')
    await waitFor(() => expect(held.fetchMock).toHaveBeenCalledTimes(1))

    fireEvent.click(button('Usar correo y contraseña'))
    held.answer(json(401, { error: { code: 'wrong_pin' }, attempts_left: 2 }))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50))
    })

    expect(onNotify).not.toHaveBeenCalled()
  })

  it('ignores a success that arrives after it left', async () => {
    const held = holdPin()
    const onSignedIn = vi.fn()
    render(<PinScreen device={DEVICE} onSignedIn={onSignedIn} onEmail={vi.fn()} />)
    press('1', '2', '3', '4')
    await waitFor(() => expect(held.fetchMock).toHaveBeenCalledTimes(1))

    fireEvent.click(button('Usar correo y contraseña'))
    held.answer(json(200, {}))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50))
    })

    expect(onSignedIn).not.toHaveBeenCalled()
  })

  it('ignores an answer that arrives after it was removed from the page', async () => {
    const held = holdPin()
    const onNotify = vi.fn()
    const { unmount } = render(
      <PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} onNotify={onNotify} />,
    )
    press('1', '2', '3', '4')
    await waitFor(() => expect(held.fetchMock).toHaveBeenCalledTimes(1))

    unmount()
    held.answer(json(500))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50))
    })

    expect(onNotify).not.toHaveBeenCalled()
  })
})

describe('PinScreen keeps what the page needs to remember', () => {
  it('tells the page the lock time, so a return to the PIN is still locked', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () => json(423, { locked_until: '2030-01-01T10:00:00.000Z' })),
    )
    const onLocked = vi.fn()
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} onLocked={onLocked} />)

    press('1', '2', '3', '4')

    await waitFor(() => expect(onLocked).toHaveBeenCalledTimes(1))
    expect((onLocked.mock.calls[0][0] as Date).toISOString()).toBe('2030-01-01T10:00:00.000Z')
  })

  it('tells the page a lock with no end time too', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () => json(423, {})),
    )
    const onLocked = vi.fn()
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} onLocked={onLocked} />)

    press('1', '2', '3', '4')

    await waitFor(() => expect(onLocked).toHaveBeenCalledWith(null))
  })

  it('tells a refused forget in the toast, and writes nothing in the panel', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () => json(500)),
    )
    const onNotify = vi.fn()
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} onNotify={onNotify} />)
    fireEvent.click(button('Olvidar este dispositivo'))

    fireEvent.click(button('Olvidar dispositivo'))

    await waitFor(() =>
      expect(onNotify).toHaveBeenCalledWith(
        'No pudimos olvidar este dispositivo. Inténtalo de nuevo.',
      ),
    )
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByText(/No pudimos olvidar/)).toBeNull()
  })

  it('says in text that the last PIN was wrong, for as long as the boxes show it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () =>
        json(401, { error: { code: 'wrong_pin' }, attempts_left: 2 }),
      ),
    )
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} />)
    const group = () => screen.getByRole('group', { name: 'PIN' })
    expect(group().getAttribute('aria-describedby')).toBeNull()

    press('0', '0', '0', '0')

    await waitFor(() => expect(group().getAttribute('aria-describedby')).toBeTruthy())
    const id = group().getAttribute('aria-describedby') as string
    expect(document.getElementById(id)?.textContent).toBe('PIN incorrecto. Te quedan 2 intentos.')

    press('1')
    expect(group().getAttribute('aria-describedby')).toBeNull()
  })
})
