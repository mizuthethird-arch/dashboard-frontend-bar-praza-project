// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ApiError } from '../../../shared/api/errors'
import { RevokeDialog } from './RevokeDialog'

afterEach(cleanup)

function open(overrides: Partial<Parameters<typeof RevokeDialog>[0]> = {}) {
  const props = {
    name: 'Tablet barra',
    busy: false,
    error: null,
    onConfirm: vi.fn(),
    onClose: vi.fn(),
    ...overrides,
  }
  render(<RevokeDialog {...props} />)
  return props
}

describe('the disconnect dialog', () => {
  it('names the device and starts with focus on Cancelar, the safe choice', () => {
    open()

    expect(screen.getByRole('dialog', { name: 'Desconectar dispositivo' })).toBeTruthy()
    expect(screen.getByText(/Tablet barra/)).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancelar' }))
  })

  it('shows a name with markup in it as plain text', () => {
    open({ name: '<b>Caja</b>' })

    expect(screen.getByText(/<b>Caja<\/b>/)).toBeTruthy()
    expect(document.querySelector('dialog b, [role="dialog"] b')).toBeNull()
  })

  it('sends the disconnect only when Desconectar is pressed', () => {
    const props = open()

    fireEvent.click(screen.getByRole('button', { name: 'Desconectar' }))

    expect(props.onConfirm).toHaveBeenCalledTimes(1)
  })

  it('closes on Cancelar and on Escape, without sending anything', () => {
    const props = open()

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })

    expect(props.onClose).toHaveBeenCalledTimes(2)
    expect(props.onConfirm).not.toHaveBeenCalled()
  })

  it('disables the confirmation while the disconnect is in flight', () => {
    const props = open({ busy: true })

    const confirm = screen.getByRole('button', { name: 'Desconectar' })
    expect(confirm.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(confirm)

    expect(props.onConfirm).not.toHaveBeenCalled()
  })

  it('keeps Tab inside the dialog: from Desconectar it returns to Cancelar', () => {
    open()
    screen.getByRole('button', { name: 'Desconectar' }).focus()

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Tab' })

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancelar' }))
  })

  it('keeps Shift+Tab inside the dialog: from Cancelar it goes to Desconectar', () => {
    open()

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Tab', shiftKey: true })

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Desconectar' }))
  })

  it('shows the reason a disconnect was refused, and keeps the dialog open', () => {
    open({ error: new ApiError('forbidden') })

    expect(screen.getByRole('alert').textContent).toBe('No tienes permiso para esta acción.')
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
})
