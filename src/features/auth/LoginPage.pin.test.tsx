// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { LoginPage } from './LoginPage'

const accept = vi.fn(async () => ({ ok: true as const }))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('LoginPage PIN option', () => {
  it('keeps the PIN option off when no device is remembered', () => {
    render(<LoginPage authenticate={accept} />)

    const pin = screen.getByRole('button', { name: 'Continuar con PIN' }) as HTMLButtonElement
    expect(pin.disabled).toBe(true)
  })

  it('turns the PIN option on when a device is remembered, and opens the PIN when pressed', () => {
    const onPin = vi.fn()
    render(<LoginPage authenticate={accept} pinAvailable onPin={onPin} />)

    const pin = screen.getByRole('button', { name: 'Continuar con PIN' }) as HTMLButtonElement
    expect(pin.disabled).toBe(false)
    fireEvent.click(pin)
    expect(onPin).toHaveBeenCalledTimes(1)
  })

  it('shows the notice it was given as a toast when the page opens', async () => {
    const notice = 'Este dispositivo ya no está recordado. Entra con tu email.'
    render(<LoginPage authenticate={accept} notice={notice} />)

    expect(await screen.findByText(notice)).toBeTruthy()
  })
})
