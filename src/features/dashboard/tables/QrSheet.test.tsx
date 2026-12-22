// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { qrFor } from '../../../test/tables-api'
import { QrSheet } from './QrSheet'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const drawing = (label: string) =>
  screen.getByRole('img', { name: `Código QR de la mesa ${label}` }).outerHTML

describe('the sheet of QR codes', () => {
  it('shows the code, the table and what to do for every table', () => {
    render(<QrSheet codes={[qrFor('4'), qrFor('T1')]} />)

    expect(drawing('4')).toContain('<svg')
    expect(drawing('T1')).toContain('<svg')
    expect(screen.getByText('Mesa 4')).toBeDefined()
    expect(screen.getByText('Mesa T1')).toBeDefined()
    expect(screen.getAllByText('Escanea y pide desde la mesa')).toHaveLength(2)
    expect(screen.getAllByText('Bar Praza')).toHaveLength(2)
  })

  it('draws the address of the code, so another address gives another drawing', () => {
    const code = qrFor('4')
    const { rerender } = render(<QrSheet codes={[code]} />)
    const first = drawing('4')

    rerender(<QrSheet codes={[{ ...code, url: qrFor('5').url }]} />)
    expect(drawing('4')).not.toBe(first)

    rerender(<QrSheet codes={[code]} />)
    expect(drawing('4')).toBe(first)
  })

  it('shows a label with HTML as plain text', () => {
    render(<QrSheet codes={[{ ...qrFor('4'), table_label: '<b>4</b>' }]} />)

    expect(screen.getByText('Mesa <b>4</b>')).toBeDefined()
  })

  it('prints only when asked', () => {
    const print = vi.fn()
    vi.stubGlobal('print', print)
    render(<QrSheet codes={[qrFor('4')]} />)
    expect(print).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Imprimir' }))

    expect(print).toHaveBeenCalledTimes(1)
  })
})
