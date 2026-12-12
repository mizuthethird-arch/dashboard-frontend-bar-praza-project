// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { json } from '../../../test/bar-api'
import { openPage } from '../../../test/content-page-harness'
import {
  ACEITE,
  COUNT,
  COUNT_CLOSE,
  COUNT_LINES,
  PULPO,
  sentBody,
  stubStockApi,
} from '../../../test/stock-api'
import { StockPage } from './StockPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const ADJUSTER = ['stock.adjust']
const OPEN = { 'GET /api/v1/stock/counts/current': json(COUNT) }
const counted = (milli: number) => ({
  ...COUNT,
  lines: [
    COUNT.lines[0],
    { ...COUNT.lines[1], counted_milli: milli, delta_milli: milli - 1_200_000 },
  ],
})
const calls = (fetcher: ReturnType<typeof stubStockApi>, method: string, path: string) =>
  fetcher.mock.calls.filter(([url, init]) => url === path && (init?.method ?? 'GET') === method)

async function openCountTab() {
  const user = openPage(<StockPage />, ADJUSTER)
  await screen.findByText('Pulpo cocido')
  await user.click(screen.getByRole('tab', { name: 'Recuento' }))
  return user
}

describe('Recuento', () => {
  it('offers to start a count when none is open and shows its lines', async () => {
    const fetcher = stubStockApi()
    const user = await openCountTab()
    expect(await screen.findByText('No hay ningún recuento abierto.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Empezar recuento' }))
    expect(await screen.findByText('1 de 2 contados')).toBeTruthy()
    expect(calls(fetcher, 'POST', '/api/v1/stock/counts')).toHaveLength(1)
    expect(screen.getByText(/recuento empezado .* por Carmen/)).toBeTruthy()
    const table = within(screen.getByRole('region', { name: 'Artículo' }))
    expect(table.getByText('1,2 kg')).toBeTruthy()
    expect(table.getByText('Sin contar')).toBeTruthy()
    expect(table.getByLabelText('Contado de Aceite de oliva (l)')).toHaveProperty('value', '7')
  })

  it('opens the count already started by another device', async () => {
    stubStockApi({
      ...OPEN,
      'POST /api/v1/stock/counts': json({ error: { code: 'count_open' } }, 409),
    })
    await openCountTab()
    expect(await screen.findByText('1 de 2 contados')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Empezar recuento' })).toBeNull()
  })

  it('reloads the open count when another device started one at the same time', async () => {
    let started = false
    const fetcher = stubStockApi({
      'GET /api/v1/stock/counts/current': () =>
        started ? json(COUNT)() : json({ error: { code: 'not_found' } }, 404)(),
      'POST /api/v1/stock/counts': () => {
        started = true
        return json({ error: { code: 'count_open' } }, 409)()
      },
    })
    const user = await openCountTab()
    await user.click(await screen.findByRole('button', { name: 'Empezar recuento' }))
    expect(await screen.findByText('1 de 2 contados')).toBeTruthy()
    expect(calls(fetcher, 'GET', '/api/v1/stock/counts/current').length).toBeGreaterThan(1)
  })

  it('saves a line when the field is left and shows the difference', async () => {
    const fetcher = stubStockApi({ ...OPEN, [`PUT ${COUNT_LINES}`]: json(counted(1_000_000)) })
    const user = await openCountTab()
    const field = await screen.findByLabelText('Contado de Pulpo cocido (kg)')
    await user.type(field, '1')
    await user.tab()
    await vi.waitFor(() =>
      expect(sentBody(fetcher, 'PUT', COUNT_LINES)).toEqual({
        lines: [{ stock_item_id: PULPO.id, counted_milli: 1_000_000 }],
      }),
    )
    expect(await screen.findByText('−0,2 kg')).toBeTruthy()
    expect(screen.getByText('2 de 2 contados')).toBeTruthy()
    await user.click(field)
    await user.tab()
    expect(calls(fetcher, 'PUT', COUNT_LINES)).toHaveLength(1)
  })

  it('refuses a quantity that is not a number from 0 without sending it', async () => {
    const fetcher = stubStockApi(OPEN)
    const user = await openCountTab()
    await user.type(await screen.findByLabelText('Contado de Pulpo cocido (kg)'), 'mucho')
    await user.tab()
    expect(screen.getByText('Lo que hay es un número de 0 en adelante.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Guardar y seguir luego' }))
    expect(calls(fetcher, 'PUT', COUNT_LINES)).toHaveLength(0)
  })

  it('filters lines with a difference and lines not counted', async () => {
    stubStockApi({ 'GET /api/v1/stock/counts/current': json(counted(1_500_000)) })
    const user = await openCountTab()
    await screen.findByText('2 de 2 contados')
    const table = () => within(screen.getByRole('region', { name: 'Artículo' }))
    await user.click(screen.getByRole('button', { name: 'Con diferencia' }))
    expect(table().getByText('Pulpo cocido')).toBeTruthy()
    expect(table().queryByText('Aceite de oliva')).toBeNull()
    expect(table().getByText('+0,3 kg')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Sin contar' }))
    expect(screen.getByText('No hay artículos en este filtro.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Todos' }))
    expect(table().getByText('Aceite de oliva')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Todos' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('saves the typed lines with Guardar y seguir luego', async () => {
    const fetcher = stubStockApi(OPEN)
    const user = await openCountTab()
    await user.type(await screen.findByLabelText('Contado de Pulpo cocido (kg)'), '0,9')
    await user.click(screen.getByRole('button', { name: 'Guardar y seguir luego' }))
    expect(await screen.findByText('Recuento guardado. Puedes seguir luego.')).toBeTruthy()
    expect(sentBody(fetcher, 'PUT', COUNT_LINES)).toEqual({
      lines: [{ stock_item_id: PULPO.id, counted_milli: 900_000 }],
    })
  })

  it('asks before closing, then closes and reloads the stock and movements', async () => {
    const fetcher = stubStockApi({ 'GET /api/v1/stock/counts/current': json(counted(1_000_000)) })
    const user = await openCountTab()
    await user.click(await screen.findByRole('button', { name: 'Cerrar recuento' }))
    const dialog = within(screen.getByRole('dialog', { name: '¿Cerrar el recuento?' }))
    expect(dialog.getByText('Se creará 1 movimiento de ajuste con las diferencias.')).toBeTruthy()
    await user.click(dialog.getByRole('button', { name: 'Seguir contando' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Cerrar recuento' }))
    await user.click(screen.getByRole('button', { name: 'Cerrar y ajustar' }))
    expect(await screen.findByText('Recuento cerrado con 1 ajuste.')).toBeTruthy()
    expect(sentBody(fetcher, 'POST', COUNT_CLOSE)).toEqual({ skip_uncounted: true })
    expect(calls(fetcher, 'GET', '/api/v1/stock').length).toBeGreaterThan(1)
    expect(screen.getByRole('button', { name: 'Empezar recuento' })).toBeTruthy()
  })

  it('says how many lines stay as they are and how many adjustments are made', async () => {
    const twoOff = {
      ...COUNT,
      lines: [
        {
          ...COUNT.lines[0],
          stock_item_id: ACEITE.id,
          counted_milli: 6_000_000,
          delta_milli: -1_000_000,
        },
        {
          ...COUNT.lines[1],
          stock_item_id: 'x',
          name: 'Otro',
          counted_milli: 2_000_000,
          delta_milli: 800_000,
        },
        { ...COUNT.lines[1] },
        { ...COUNT.lines[1], stock_item_id: 'y', name: 'Pan' },
      ],
    }
    stubStockApi({ 'GET /api/v1/stock/counts/current': json(twoOff) })
    const user = await openCountTab()
    await user.click(await screen.findByRole('button', { name: 'Cerrar recuento' }))
    const dialog = within(screen.getByRole('dialog'))
    expect(dialog.getByText('Se crearán 2 movimientos de ajuste con las diferencias.')).toBeTruthy()
    expect(dialog.getByText('2 artículos sin contar se dejan como están.')).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('says when another device closed the count and shows the next one', async () => {
    stubStockApi({
      ...OPEN,
      [`POST ${COUNT_CLOSE}`]: json({ error: { code: 'count_closed' } }, 409),
      [`PUT ${COUNT_LINES}`]: json({ error: { code: 'count_closed' } }, 409),
    })
    const user = await openCountTab()
    await user.type(await screen.findByLabelText('Contado de Pulpo cocido (kg)'), '1')
    await user.tab()
    expect(await screen.findByText('Otra persona cerró este recuento.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Cerrar recuento' }))
    await user.click(screen.getByRole('button', { name: 'Cerrar y ajustar' }))
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByText('Otra persona cerró este recuento.')).toBeTruthy()
  })

  it('shows a failed save and a failed load with a retry', async () => {
    let fail = true
    stubStockApi({
      'GET /api/v1/stock/counts/current': () => (fail ? json({}, 500)() : json(COUNT)()),
      [`PUT ${COUNT_LINES}`]: json({}, 500),
    })
    const user = await openCountTab()
    fail = false
    await user.click(await screen.findByRole('button', { name: 'Reintentar' }))
    await user.type(await screen.findByLabelText('Contado de Pulpo cocido (kg)'), '1')
    await user.tab()
    expect(await screen.findByRole('alert')).toBeTruthy()
  })
})
