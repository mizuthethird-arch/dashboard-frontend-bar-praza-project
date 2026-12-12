// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { json } from '../../../test/bar-api'
import { openPage } from '../../../test/content-page-harness'
import { sentBody, SHOPPING_LINE, SHOPPING_PULPO, stubStockApi } from '../../../test/stock-api'
import { StockPage } from './StockPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const ADJUSTER = ['stock.adjust']
const MANAGER = ['stock.adjust', 'stock.manage']
const calls = (fetcher: ReturnType<typeof stubStockApi>, method: string, path: string) =>
  fetcher.mock.calls.filter(([url, init]) => url === path && (init?.method ?? 'GET') === method)

async function openShoppingTab(permissions = ADJUSTER) {
  const user = openPage(<StockPage />, permissions)
  await screen.findByText('Pulpo cocido')
  await user.click(screen.getByRole('tab', { name: 'Lista de compra' }))
  await screen.findByText('Pan de Cea')
  return user
}

describe('Lista de compra', () => {
  it('lists what to buy by supplier with the amount, what there is and the minimum', async () => {
    stubStockApi()
    await openShoppingTab()
    const table = within(screen.getByRole('region', { name: 'Comprado' }))
    expect(table.getByText('Mariscos Rías')).toBeTruthy()
    expect(table.getByText('Sin proveedor')).toBeTruthy()
    expect(table.getByText('1,2 kg')).toBeTruthy()
    expect(table.getByText('3 kg')).toBeTruthy()
    expect(table.getByLabelText('Comprar de Pulpo cocido (kg)')).toHaveProperty('value', '1,8')
    expect(table.getByLabelText('Comprar de Pan de Cea (ud)')).toHaveProperty('value', '8')
    expect(table.getByRole('checkbox', { name: 'Pan de Cea comprado' })).toHaveProperty(
      'checked',
      true,
    )
    expect(screen.getByText('2 artículos · 1 comprado')).toBeTruthy()
  })

  it('says when nothing is under its minimum', async () => {
    stubStockApi({ 'GET /api/v1/shopping-list': json({ lines: [] }) })
    const user = openPage(<StockPage />, ADJUSTER)
    await screen.findByText('Pulpo cocido')
    await user.click(screen.getByRole('tab', { name: 'Lista de compra' }))
    expect(await screen.findByText('No hay nada bajo mínimo. No hace falta comprar.')).toBeTruthy()
  })

  it('ticks a line as bought', async () => {
    const fetcher = stubStockApi()
    const user = await openShoppingTab()
    await user.click(screen.getByRole('checkbox', { name: 'Pulpo cocido comprado' }))
    expect(await screen.findByText('2 artículos · 2 comprados')).toBeTruthy()
    expect(sentBody(fetcher, 'PATCH', SHOPPING_LINE)).toEqual({ bought: true })
  })

  it('saves a new amount when the field is left', async () => {
    const fetcher = stubStockApi({
      [`PATCH ${SHOPPING_LINE}`]: json({ ...SHOPPING_PULPO, quantity_milli: 2_500_000 }),
    })
    const user = await openShoppingTab()
    const field = screen.getByLabelText('Comprar de Pulpo cocido (kg)')
    await user.clear(field)
    await user.type(field, '2,5')
    await user.tab()
    expect(await screen.findByText('Cantidad guardada.')).toBeTruthy()
    expect(sentBody(fetcher, 'PATCH', SHOPPING_LINE)).toEqual({ quantity_milli: 2_500_000 })
  })

  it('refuses an amount of 0 or letters without sending it, and sends nothing when unchanged', async () => {
    const fetcher = stubStockApi()
    const user = await openShoppingTab()
    const field = screen.getByLabelText('Comprar de Pulpo cocido (kg)')
    await user.click(field)
    await user.tab()
    await user.clear(field)
    await user.type(field, '0')
    await user.tab()
    expect(
      await screen.findByText('La cantidad es un número mayor que 0, como 2 o 0,5.'),
    ).toBeTruthy()
    await user.clear(field)
    await user.type(field, 'mucho')
    await user.tab()
    expect(calls(fetcher, 'PATCH', SHOPPING_LINE)).toHaveLength(0)
  })

  it('reloads the list when an item left it meanwhile', async () => {
    let gone = false
    const fetcher = stubStockApi({
      [`PATCH ${SHOPPING_LINE}`]: () => {
        gone = true
        return json({ error: { code: 'not_found', message: 'x' } }, 404)()
      },
      'GET /api/v1/shopping-list': () =>
        json({
          lines: gone
            ? []
            : [SHOPPING_PULPO, { ...SHOPPING_PULPO, stock_item_id: 'x', name: 'Pan de Cea' }],
        })(),
    })
    const user = await openShoppingTab()
    await user.click(screen.getByRole('checkbox', { name: 'Pulpo cocido comprado' }))
    expect(await screen.findByText('Este artículo ya no está bajo mínimo.')).toBeTruthy()
    expect(calls(fetcher, 'GET', '/api/v1/shopping-list').length).toBeGreaterThan(1)
  })

  it('says when a change could not be saved', async () => {
    stubStockApi({ [`PATCH ${SHOPPING_LINE}`]: json({ error: { code: 'x' } }, 500) })
    const user = await openShoppingTab()
    await user.click(screen.getByRole('checkbox', { name: 'Pulpo cocido comprado' }))
    expect(await screen.findByText('No se pudo guardar. Inténtalo de nuevo.')).toBeTruthy()
  })

  it('lets a manager make a read-only link to share', async () => {
    const fetcher = stubStockApi()
    const user = await openShoppingTab(MANAGER)
    await user.click(screen.getByRole('button', { name: 'Compartir lista' }))
    const link = await screen.findByLabelText('Enlace de solo lectura')
    expect(link).toHaveProperty('value', `${window.location.origin}/lista-compra#tok-abc`)
    expect(screen.getByText(/Caduca el 18\/12\/2026/)).toBeTruthy()
    expect(calls(fetcher, 'POST', '/api/v1/shopping-list/share')).toHaveLength(1)
  })

  it('says when the link could not be made', async () => {
    stubStockApi({
      'POST /api/v1/shopping-list/share': json({ error: { code: 'share_failed' } }, 502),
    })
    const user = await openShoppingTab(MANAGER)
    await user.click(screen.getByRole('button', { name: 'Compartir lista' }))
    expect(await screen.findByText('No se pudo crear el enlace. Inténtalo de nuevo.')).toBeTruthy()
  })

  it('hides the share button from staff without stock.manage', async () => {
    stubStockApi()
    await openShoppingTab()
    expect(screen.queryByRole('button', { name: 'Compartir lista' })).toBeNull()
  })

  it('shows the forbidden message when the list is refused', async () => {
    stubStockApi({ 'GET /api/v1/shopping-list': json({ error: { code: 'forbidden' } }, 403) })
    const user = openPage(<StockPage />, ADJUSTER)
    await screen.findByText('Pulpo cocido')
    await user.click(screen.getByRole('tab', { name: 'Lista de compra' }))
    expect(await screen.findByText('No tienes permiso para ver el stock.')).toBeTruthy()
  })
})
