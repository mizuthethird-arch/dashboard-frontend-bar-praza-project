// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { PauseDialog } from './PauseDialog'

afterEach(cleanup)

function open(overrides: Partial<Parameters<typeof PauseDialog>[0]> = {}) {
  const props = {
    busy: false,
    failed: false,
    onChoose: vi.fn(),
    onClose: vi.fn(),
    ...overrides,
  }
  render(<PauseDialog {...props} />)
  return props
}

describe('the pause dialog', () => {
  it('starts with focus on the first option and offers a cancel that closes it', () => {
    const props = open()

    expect(document.activeElement).toBe(screen.getByRole('button', { name: '15 min' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))

    expect(props.onClose).toHaveBeenCalledTimes(1)
  })

  it('disables the options while a choice is in flight, so none can be sent', () => {
    const props = open({ busy: true })

    expect(screen.getByRole('button', { name: '30 min' }).getAttribute('aria-disabled')).toBe(
      'true',
    )
    fireEvent.click(screen.getByRole('button', { name: '30 min' }))

    expect(props.onChoose).not.toHaveBeenCalled()
  })

  it('keeps Tab inside the dialog: from the last control it returns to the first', () => {
    open()
    const dialog = screen.getByRole('dialog')
    const last = screen.getByRole('button', { name: 'Cancelar' })
    last.focus()

    fireEvent.keyDown(dialog, { key: 'Tab' })

    expect(document.activeElement).toBe(screen.getByRole('button', { name: '15 min' }))
  })

  it('keeps Shift+Tab inside the dialog: from the first control it goes to the last', () => {
    open()
    const dialog = screen.getByRole('dialog')
    screen.getByRole('button', { name: '15 min' }).focus()

    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true })

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancelar' }))
  })

  it('leaves Tab alone between two controls, and ignores other keys', () => {
    const props = open()
    const dialog = screen.getByRole('dialog')
    const middle = screen.getByRole('button', { name: '30 min' })
    middle.focus()

    fireEvent.keyDown(dialog, { key: 'Tab' })
    fireEvent.keyDown(dialog, { key: 'Enter' })

    expect(document.activeElement).toBe(middle)
    expect(props.onClose).not.toHaveBeenCalled()
  })

  it('explains a failed choice in an alert', () => {
    open({ failed: true })

    expect(screen.getByRole('alert').textContent).toBe(
      'No se pudo pausar los pedidos. Inténtalo de nuevo.',
    )
  })
})

describe('the pause dialog motion', () => {
  it('fades its backdrop in and raises the panel', () => {
    open()
    const dialog = screen.getByRole('dialog')

    expect(dialog.getAttribute('data-motion')).toBe('modal')
    expect(dialog.parentElement?.getAttribute('data-motion')).toBe('backdrop')
  })
})

describe('the pause dialog closing motion', () => {
  it('plays the closing motion before it asks to close', () => {
    vi.useFakeTimers()
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    const props = open()

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.getByRole('dialog').getAttribute('data-leaving')).toBe('true')
    expect(props.onClose).not.toHaveBeenCalled()

    act(() => vi.advanceTimersByTime(240))
    expect(props.onClose).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
})
