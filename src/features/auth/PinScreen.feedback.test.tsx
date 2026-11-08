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
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async () => response.clone()),
  )
}

const press = (...keys: string[]) => keys.forEach((k) => fireEvent.keyDown(document, { key: k }))
const group = () => screen.getByRole('group', { name: 'PIN' })
const boxes = () => Array.from(group().children) as HTMLElement[]

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('PinScreen tells a refusal in the toast', () => {
  it('writes the wrong-PIN message under the boxes and sends nothing to the toast', async () => {
    answer(json(401, { error: { code: 'wrong_pin' }, attempts_left: 2 }))
    const onNotify = vi.fn()
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} onNotify={onNotify} />)

    press('0', '0', '0', '0')

    expect(await screen.findByText('PIN incorrecto. Te quedan 2 intentos.')).toBeTruthy()
    expect(onNotify).not.toHaveBeenCalled()
  })

  it('keeps the four digits on the boxes after a wrong PIN', async () => {
    answer(json(401, { error: { code: 'wrong_pin' }, attempts_left: 2 }))
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} />)

    press('0', '0', '0', '0')

    await waitFor(() => expect(group().hasAttribute('data-shake')).toBe(true))
    expect(boxes().every((box) => box.querySelector('span') !== null)).toBe(true)
  })

  it('the next digit clears the boxes and starts a new PIN, with the message gone', async () => {
    answer(json(401, { error: { code: 'wrong_pin' }, attempts_left: 2 }))
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} />)
    press('0', '0', '0', '0')
    await screen.findByText('PIN incorrecto. Te quedan 2 intentos.')

    press('7')

    expect(boxes().filter((box) => box.querySelector('span') !== null)).toHaveLength(1)
    expect(screen.queryByText(/PIN incorrecto/)).toBeNull()
  })

  it('Backspace after a wrong PIN clears the boxes and the message', async () => {
    answer(json(401, { error: { code: 'wrong_pin' }, attempts_left: 2 }))
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} />)
    press('0', '0', '0', '0')
    await screen.findByText('PIN incorrecto. Te quedan 2 intentos.')

    press('Backspace')

    expect(boxes().every((box) => box.querySelector('span') === null)).toBe(true)
    expect(screen.queryByText(/PIN incorrecto/)).toBeNull()
  })

  it('sends a connection failure to the toast, with a fixed message', async () => {
    answer(json(500))
    const onNotify = vi.fn()
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} onNotify={onNotify} />)

    press('1', '2', '3', '4')

    await waitFor(() =>
      expect(onNotify).toHaveBeenCalledWith(
        'No pudimos conectar con el servidor. Inténtalo de nuevo.',
      ),
    )
  })

  it('sends a rate limit to the toast and keeps the countdown in the panel', async () => {
    answer(json(429, undefined, { 'Retry-After': '30' }))
    const onNotify = vi.fn()
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} onNotify={onNotify} />)

    press('1', '2', '3', '4')

    await waitFor(() =>
      expect(onNotify).toHaveBeenCalledWith(
        'Demasiados intentos. Espera 30 s para volver a probar.',
      ),
    )
    expect(screen.getByText(/Vuelve a intentarlo en 30 s\./)).toBeTruthy()
  })
})

describe('PinScreen marks a wrong PIN on the boxes', () => {
  it('outlines the four boxes in the error colour and shakes them', async () => {
    answer(json(401, { error: { code: 'wrong_pin' }, attempts_left: 2 }))
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} />)
    expect(group().hasAttribute('data-shake')).toBe(false)
    expect(boxes().every((box) => box.className.includes('border-ink'))).toBe(true)

    press('0', '0', '0', '0')

    await waitFor(() => expect(group().hasAttribute('data-shake')).toBe(true))
    expect(boxes()).toHaveLength(4)
    expect(boxes().every((box) => box.className.includes('border-vino'))).toBe(true)
    expect(boxes().some((box) => box.className.includes('border-ink'))).toBe(false)
  })

  it('does not outline the boxes for a connection failure', async () => {
    answer(json(500))
    const onNotify = vi.fn()
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} onNotify={onNotify} />)

    press('1', '2', '3', '4')

    await waitFor(() => expect(onNotify).toHaveBeenCalled())
    expect(group().hasAttribute('data-shake')).toBe(false)
    expect(boxes().some((box) => box.className.includes('border-vino'))).toBe(false)
  })

  it('takes the outline and the shake away when the next digit is typed', async () => {
    answer(json(401, { error: { code: 'wrong_pin' }, attempts_left: 2 }))
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} />)
    press('0', '0', '0', '0')
    await waitFor(() => expect(group().hasAttribute('data-shake')).toBe(true))

    press('1')

    expect(group().hasAttribute('data-shake')).toBe(false)
    expect(boxes().some((box) => box.className.includes('border-vino'))).toBe(false)
  })

  it('shakes again on a second wrong PIN, because the group is drawn anew', async () => {
    answer(json(401, { error: { code: 'wrong_pin' }, attempts_left: 1 }))
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} />)
    press('0', '0', '0', '0')
    await waitFor(() => expect(group().hasAttribute('data-shake')).toBe(true))
    const first = group()

    press('1', '1', '1', '1')

    await waitFor(() => expect(group()).not.toBe(first))
    expect(group().hasAttribute('data-shake')).toBe(true)
  })
})

describe('PinScreen links and buttons have hover and press', () => {
  const links = [
    'Volver',
    '¿Olvidaste el PIN?',
    'Usar correo y contraseña',
    'Olvidar este dispositivo',
  ]

  it.each(links)('"%s" inverts on hover and on press', (name) => {
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} />)

    const { className } = screen.getByRole('button', { name })

    expect(className).toMatch(/hover:bg-ink/)
    expect(className).toMatch(/active:bg-ink/)
    expect(className).toMatch(/hover:text-paper/)
    expect(className).toMatch(/active:text-paper/)
  })

  it('gives the forget view the same hover and press, and the block button its press shift', () => {
    render(<PinScreen device={DEVICE} onSignedIn={vi.fn()} onEmail={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Olvidar este dispositivo' }))

    const cancel = screen.getByRole('button', { name: 'Cancelar' }).className
    const forget = screen.getByRole('button', { name: 'Olvidar dispositivo' }).className

    expect(cancel).toMatch(/hover:bg-ink/)
    expect(cancel).toMatch(/active:bg-ink/)
    expect(forget).toMatch(/hover:bg-action-invert/)
    expect(forget).toMatch(/active:bg-action-invert/)
    expect(forget).toMatch(/active:translate-/)
  })
})
