// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { json } from '../../../test/bar-api'
import { openPage } from '../../../test/content-page-harness'
import { ACEITE, ENTRADA, MERMA, PULPO, sentBody, stubStockApi } from '../../../test/stock-api'
import { StockPage } from './StockPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const ADJUSTER = ['stock.adjust']
const conflict = (code: string) => json({ error: { code, message: 'x' } }, 409)

async function openMovement(name = 'Pulpo cocido') {
  const user = openPage(<StockPage />, ADJUSTER)
  await screen.findByText('Pulpo cocido')
  await user.click(screen.getByRole('button', { name: `Movimiento de ${name}` }))
  return { user, form: within(screen.getByRole('form', { name: `Movimiento de ${name}` })) }
}

describe('Entrada, merma and recuento', () => {
  it('offers a movement only for items that track stock and are not archived', async () => {
    stubStockApi()
    openPage(<StockPage />, ADJUSTER)
    await screen.findByText('Pulpo cocido')
    expect(screen.getByRole('button', { name: 'Movimiento de Aceite de oliva' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Movimiento de Estrella Galicia' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Editar/ })).toBeNull()
  })

  it('records an Entrada in kg with a note and reloads the stock', async () => {
    const fetcher = stubStockApi()
    const { user, form } = await openMovement()
    await user.type(form.getByLabelText('Cantidad (kg)'), '2')
    await user.type(form.getByLabelText('Nota'), 'Albarán 12')
    await user.click(form.getByRole('button', { name: 'Guardar' }))
    await vi.waitFor(() => expect(screen.queryByRole('form')).toBeNull())
    expect(sentBody(fetcher, 'POST', '/api/v1/stock/movements')).toEqual({
      stock_item_id: PULPO.id,
      kind: 'in',
      quantity_milli: 2_000_000,
      note: 'Albarán 12',
    })
    expect(screen.getByRole('status').textContent).toBe(
      'Entrada guardada: Pulpo cocido, ahora 3,2 kg.',
    )
    expect(fetcher.mock.calls.filter(([url]) => url === '/api/v1/stock')).toHaveLength(2)
  })

  it('sends a Merma and a Recuento with the quantity typed and no note', async () => {
    const fetcher = stubStockApi()
    const { user, form } = await openMovement('Aceite de oliva')
    await user.selectOptions(form.getByLabelText('Tipo'), 'waste')
    await user.type(form.getByLabelText('Cantidad (l)'), '0,5')
    await user.click(form.getByRole('button', { name: 'Guardar' }))
    await vi.waitFor(() => expect(screen.queryByRole('form')).toBeNull())
    expect(sentBody(fetcher, 'POST', '/api/v1/stock/movements')).toMatchObject({
      kind: 'waste',
      quantity_milli: 500_000,
      note: null,
    })
    await user.click(screen.getByRole('button', { name: 'Movimiento de Aceite de oliva' }))
    const count = within(screen.getByRole('form', { name: 'Movimiento de Aceite de oliva' }))
    await user.selectOptions(count.getByLabelText('Tipo'), 'count')
    expect(count.getByLabelText('Hay ahora (l)')).toBeTruthy()
    await user.type(count.getByLabelText('Hay ahora (l)'), '0')
    await user.click(count.getByRole('button', { name: 'Guardar' }))
    await vi.waitFor(() => expect(screen.queryByRole('form')).toBeNull())
    expect(sentBody(fetcher, 'POST', '/api/v1/stock/movements')).toMatchObject({
      kind: 'count',
      quantity_milli: 0,
    })
  })

  it('refuses an empty or zero Entrada before sending', async () => {
    const fetcher = stubStockApi()
    const { user, form } = await openMovement()
    await user.type(form.getByLabelText('Cantidad (kg)'), 'mucho')
    await user.click(form.getByRole('button', { name: 'Guardar' }))
    expect(form.getByRole('alert').textContent).toBe('La cantidad es un número mayor que 0.')
    await user.clear(form.getByLabelText('Cantidad (kg)'))
    await user.type(form.getByLabelText('Cantidad (kg)'), '0')
    await user.click(form.getByRole('button', { name: 'Guardar' }))
    expect(form.getByRole('alert').textContent).toBe('La cantidad es un número mayor que 0.')
    expect(fetcher.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
  })

  it('reuses one Idempotency-Key when the same movement is sent again', async () => {
    let calls = 0
    const fetcher = stubStockApi({
      'POST /api/v1/stock/movements': () => {
        calls += 1
        return calls === 1
          ? new Response(null, { status: 503 })
          : json({ movement: ENTRADA, item: PULPO }, 201)()
      },
    })
    const { user, form } = await openMovement()
    await user.type(form.getByLabelText('Cantidad (kg)'), '2')
    await user.click(form.getByRole('button', { name: 'Guardar' }))
    expect(await form.findByRole('alert')).toBeTruthy()
    await user.click(form.getByRole('button', { name: 'Guardar' }))
    await vi.waitFor(() => expect(screen.queryByRole('form')).toBeNull())
    const keys = fetcher.mock.calls
      .filter(([, init]) => init?.method === 'POST')
      .map(([, init]) => (init?.headers as Record<string, string>)['Idempotency-Key'])
    expect(keys).toHaveLength(2)
    expect(keys[0]).toBe(keys[1])
  })

  it.each([
    ['item_archived', 'El artículo está archivado.'],
    ['not_tracked', 'Este artículo no controla stock.'],
  ])('explains %s', async (code, text) => {
    stubStockApi({ 'POST /api/v1/stock/movements': conflict(code) })
    const { user, form } = await openMovement()
    await user.type(form.getByLabelText('Cantidad (kg)'), '1')
    await user.click(form.getByRole('button', { name: 'Guardar' }))
    expect((await form.findByRole('alert')).textContent).toBe(text)
  })

  it('closes the form on Cancelar', async () => {
    stubStockApi()
    const { user, form } = await openMovement()
    await user.click(form.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('form')).toBeNull()
  })
})

describe('Movimientos tab', () => {
  async function openTab(answers = {}) {
    const fetcher = stubStockApi(answers)
    const user = openPage(<StockPage />, ADJUSTER)
    await screen.findByText('Pulpo cocido')
    await user.click(screen.getByRole('tab', { name: 'Movimientos' }))
    return { fetcher, user }
  }

  it('lists the movements newest first with item, kind, change, level, person and note', async () => {
    await openTab()
    const table = within(await screen.findByRole('table'))
    const rows = table.getAllByRole('row').slice(1)
    expect(within(rows[0] as HTMLElement).getByText('Pulpo cocido')).toBeTruthy()
    expect(within(rows[0] as HTMLElement).getByText('Entrada')).toBeTruthy()
    expect(within(rows[0] as HTMLElement).getByText('+2 kg')).toBeTruthy()
    expect(within(rows[0] as HTMLElement).getByText('3,2 kg')).toBeTruthy()
    expect(within(rows[0] as HTMLElement).getByText('Uxía')).toBeTruthy()
    expect(within(rows[0] as HTMLElement).getByText('Albarán 12')).toBeTruthy()
    expect(within(rows[0] as HTMLElement).getByText('10/12 10:30')).toBeTruthy()
    expect(within(rows[1] as HTMLElement).getByText('Merma')).toBeTruthy()
    expect(within(rows[1] as HTMLElement).getByText('−0,5 l')).toBeTruthy()
  })

  it('filters by item and kind', async () => {
    const { user, fetcher } = await openTab({
      [`GET /api/v1/stock/movements?stock_item_id=${ACEITE.id}`]: json({
        movements: [MERMA],
        next_cursor: null,
      }),
      [`GET /api/v1/stock/movements?stock_item_id=${ACEITE.id}&kind=waste`]: json({
        movements: [],
        next_cursor: null,
      }),
    })
    await screen.findByRole('table')
    await user.selectOptions(screen.getByLabelText('Artículo'), 'Aceite de oliva')
    await vi.waitFor(() => expect(screen.queryByText('Albarán 12')).toBeNull())
    await user.selectOptions(screen.getByLabelText('Tipo'), 'waste')
    expect(await screen.findByText('Todavía no hay movimientos.')).toBeTruthy()
    expect(fetcher.mock.calls.map(([url]) => url)).toContain(
      `/api/v1/stock/movements?stock_item_id=${ACEITE.id}&kind=waste`,
    )
  })

  it('loads more movements after the cursor', async () => {
    const { user } = await openTab({
      'GET /api/v1/stock/movements': json({ movements: [ENTRADA], next_cursor: 'c2' }),
      'GET /api/v1/stock/movements?cursor=c2': json({ movements: [MERMA], next_cursor: null }),
    })
    await screen.findByText('Albarán 12')
    await user.click(screen.getByRole('button', { name: 'Ver más' }))
    expect(await screen.findByText('−0,5 l')).toBeTruthy()
    expect(screen.getByText('Albarán 12')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Ver más' })).toBeNull()
  })

  it('shows a failure with a retry', async () => {
    let calls = 0
    const { user } = await openTab({
      'GET /api/v1/stock/movements': () => {
        calls += 1
        return calls === 1
          ? new Response(null, { status: 500 })
          : json({ movements: [], next_cursor: null })()
      },
    })
    await user.click(await screen.findByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Todavía no hay movimientos.')).toBeTruthy()
  })

  it('shows a failure when the next page fails', async () => {
    const { user } = await openTab({
      'GET /api/v1/stock/movements': json({ movements: [ENTRADA], next_cursor: 'c2' }),
    })
    await user.click(await screen.findByRole('button', { name: 'Ver más' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
  })
})
