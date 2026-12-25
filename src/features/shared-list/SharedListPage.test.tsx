// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { json } from '../../test/bar-api'
import { SharedListPage } from './SharedListPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.location.hash = ''
})

const SHARED = '/api/v1/share/tok-abc'
const LINES = [
  {
    name: 'Pulpo cocido',
    unit: 'g',
    quantity_milli: 1_800_000,
    bought: false,
    supplier_name: 'Mariscos Rías',
  },
  { name: 'Pan de Cea', unit: 'unit', quantity_milli: 8_000, bought: true, supplier_name: null },
]

function stub(answer: () => Response) {
  const fetcher = vi.fn(() => Promise.resolve(answer()))
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}

function open(token = 'tok-abc') {
  window.location.hash = token
  render(<SharedListPage />)
}

describe('SharedListPage', () => {
  it('shows the shared list read only, with what to buy and what is bought', async () => {
    const fetcher = stub(json({ lines: LINES }))
    open()
    expect(await screen.findByRole('heading', { name: 'Lista de compra' })).toBeTruthy()
    const table = within(screen.getByRole('region', { name: 'Artículo' }))
    expect(table.getByText('Pulpo cocido')).toBeTruthy()
    expect(table.getByText('1,8 kg')).toBeTruthy()
    expect(table.getByText('Mariscos Rías')).toBeTruthy()
    expect(table.getByText('Sin proveedor')).toBeTruthy()
    expect(table.getByText('Comprado')).toBeTruthy()
    expect(table.getByText('Por comprar')).toBeTruthy()
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(fetcher).toHaveBeenCalledWith(SHARED, expect.objectContaining({ cache: 'no-store' }))
  })

  it('labels the cells of its table for the phone cards', async () => {
    stub(json({ lines: LINES }))
    open()
    await screen.findByText('Pulpo cocido')
    const table = screen.getByRole('table')
    expect(table.hasAttribute('data-phone-cards')).toBe(true)
    expect(table.style.getPropertyValue('--h1')).toBe('"Artículo"')
  })

  it('says when the list is empty', async () => {
    stub(json({ lines: [] }))
    open()
    expect(await screen.findByText('No hay nada que comprar ahora mismo.')).toBeTruthy()
  })

  it('says when the link is unknown or has expired', async () => {
    stub(json({ error: { code: 'not_found' } }, 404))
    open()
    expect(await screen.findByText('Este enlace no existe. Pide uno nuevo al bar.')).toBeTruthy()
    cleanup()
    stub(json({ error: { code: 'link_expired' } }, 410))
    open()
    expect(await screen.findByText('Este enlace ha caducado. Pide uno nuevo al bar.')).toBeTruthy()
  })

  it('treats a missing token as an unknown link without asking the server', async () => {
    const fetcher = stub(json({ lines: [] }))
    open('')
    expect(await screen.findByText('Este enlace no existe. Pide uno nuevo al bar.')).toBeTruthy()
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('reads the new link when only the fragment of the address changes', async () => {
    stub(json({ lines: LINES }))
    open()
    expect(await screen.findByText('Pulpo cocido')).toBeTruthy()
    stub(json({ error: { code: 'not_found' } }, 404))
    window.location.hash = 'another'
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    expect(await screen.findByText('Este enlace no existe. Pide uno nuevo al bar.')).toBeTruthy()
  })

  it('offers to try again when the list could not be read', async () => {
    let fail = true
    stub(() => (fail ? new Response(null, { status: 502 }) : json({ lines: LINES })()))
    open()
    const retry = await screen.findByRole('button', { name: 'Reintentar' })
    expect(screen.getByText('No se pudo cargar la lista.')).toBeTruthy()
    fail = false
    retry.click()
    expect(await screen.findByText('Pulpo cocido')).toBeTruthy()
  })

  it('has the paper, the font and the ink of the design on the full height', async () => {
    stub(json({ lines: LINES }))
    open()
    await screen.findByText('Pulpo cocido')
    const classes = [...screen.getByRole('main').classList]
    expect(classes).toEqual(
      expect.arrayContaining(['min-h-dvh', 'bg-paper', 'font-body', 'text-ink']),
    )
  })
})
