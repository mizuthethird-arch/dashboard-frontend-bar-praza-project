// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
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
const form = () => within(screen.getByRole('form', { name: 'Nuevo movimiento' }))
const posts = (fetcher: ReturnType<typeof stubStockApi>) =>
  fetcher.mock.calls.filter(([, init]) => init?.method === 'POST')

async function openMovement(name = 'Pulpo cocido') {
  const user = openPage(<StockPage />, ADJUSTER)
  await screen.findByText('Pulpo cocido')
  await user.click(screen.getByRole('button', { name: `Movimiento de ${name}` }))
  return user
}

describe('Nuevo movimiento', () => {
  it('offers a movement only for items that track stock and are not archived', async () => {
    stubStockApi()
    openPage(<StockPage />, ADJUSTER)
    await screen.findByText('Pulpo cocido')
    expect(screen.getByRole('button', { name: 'Movimiento de Aceite de oliva' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Movimiento de Estrella Galicia' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Editar/ })).toBeNull()
  })

  it('records an Entrada in kg with a note, shows the level after it and reloads the stock', async () => {
    const fetcher = stubStockApi()
    const user = await openMovement()
    expect(form().getByLabelText('Artículo')).toHaveProperty('value', PULPO.id)
    expect(
      form()
        .getByRole('button', { name: /Entrada/ })
        .getAttribute('aria-pressed'),
    ).toBe('true')
    expect(form().getByText('Ahora hay 1,2 kg')).toBeTruthy()
    await user.type(form().getByLabelText('Cantidad que entra (kg)'), '2')
    expect(form().getByText('Ahora hay 1,2 kg → quedarán 3,2 kg')).toBeTruthy()
    await user.type(form().getByLabelText('Nota'), 'Albarán 12')
    await user.click(form().getByRole('button', { name: 'Guardar entrada' }))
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

  it('sends a Merma of another item and a Recuento to zero', async () => {
    const fetcher = stubStockApi()
    const user = await openMovement()
    await user.selectOptions(form().getByLabelText('Artículo'), 'Aceite de oliva')
    await user.click(form().getByRole('button', { name: /Merma/ }))
    await user.type(form().getByLabelText('Cantidad que sale (l)'), '0,5')
    expect(form().getByText('Ahora hay 7 l → quedarán 6,5 l')).toBeTruthy()
    await user.click(form().getByRole('button', { name: 'Guardar merma' }))
    await vi.waitFor(() => expect(screen.queryByRole('form')).toBeNull())
    expect(sentBody(fetcher, 'POST', '/api/v1/stock/movements')).toEqual({
      stock_item_id: ACEITE.id,
      kind: 'waste',
      quantity_milli: 500_000,
      note: null,
    })
    await user.click(screen.getByRole('button', { name: 'Movimiento de Aceite de oliva' }))
    await user.click(form().getByRole('button', { name: /Recuento/ }))
    await user.type(form().getByLabelText('Hay ahora (l)'), '0')
    expect(form().getByText('Ahora hay 7 l → quedarán 0 l')).toBeTruthy()
    await user.click(form().getByRole('button', { name: 'Guardar recuento' }))
    await vi.waitFor(() => expect(screen.queryByRole('form')).toBeNull())
    expect(sentBody(fetcher, 'POST', '/api/v1/stock/movements')).toMatchObject({
      kind: 'count',
      quantity_milli: 0,
    })
    expect(screen.getByRole('status').textContent).toMatch(/^Recuento guardado: Aceite de oliva/)
  })

  it('refuses a quantity that is not a number or zero before sending', async () => {
    const fetcher = stubStockApi()
    const user = await openMovement()
    await user.type(form().getByLabelText('Cantidad que entra (kg)'), 'mucho')
    await user.click(form().getByRole('button', { name: 'Guardar entrada' }))
    expect(form().getByRole('alert').textContent).toBe('La cantidad es un número mayor que 0.')
    await user.clear(form().getByLabelText('Cantidad que entra (kg)'))
    await user.type(form().getByLabelText('Cantidad que entra (kg)'), '0')
    await user.click(form().getByRole('button', { name: 'Guardar entrada' }))
    expect(form().getByRole('alert').textContent).toBe('La cantidad es un número mayor que 0.')
    await user.click(form().getByRole('button', { name: /Recuento/ }))
    await user.clear(form().getByLabelText('Hay ahora (kg)'))
    await user.type(form().getByLabelText('Hay ahora (kg)'), 'x')
    await user.click(form().getByRole('button', { name: 'Guardar recuento' }))
    expect(form().getByRole('alert').textContent).toBe('Lo que hay es un número de 0 en adelante.')
    expect(posts(fetcher)).toHaveLength(0)
  })

  it('reuses the Idempotency-Key for a retry and takes a new one for a changed movement', async () => {
    const fetcher = stubStockApi({
      'POST /api/v1/stock/movements': () => new Response(null, { status: 503 }),
    })
    const user = await openMovement()
    await user.type(form().getByLabelText('Cantidad que entra (kg)'), '2')
    await user.click(form().getByRole('button', { name: 'Guardar entrada' }))
    expect(await form().findByRole('alert')).toBeTruthy()
    await user.click(form().getByRole('button', { name: 'Guardar entrada' }))
    await user.type(form().getByLabelText('Cantidad que entra (kg)'), '5')
    await user.click(form().getByRole('button', { name: 'Guardar entrada' }))
    await vi.waitFor(() => expect(posts(fetcher)).toHaveLength(3))
    const keys = posts(fetcher).map(
      ([, init]) => (init?.headers as Record<string, string>)['Idempotency-Key'],
    )
    expect(keys[0]).toBe(keys[1])
    expect(keys[2]).not.toBe(keys[1])
  })

  it.each([
    ['item_archived', 'El artículo está archivado.'],
    ['not_tracked', 'Este artículo no controla stock.'],
  ])('explains %s', async (code, text) => {
    stubStockApi({ 'POST /api/v1/stock/movements': conflict(code) })
    const user = await openMovement()
    await user.type(form().getByLabelText('Cantidad que entra (kg)'), '1')
    await user.click(form().getByRole('button', { name: 'Guardar entrada' }))
    expect((await form().findByRole('alert')).textContent).toBe(text)
  })

  it('closes the form on Cancelar', async () => {
    stubStockApi()
    const user = await openMovement()
    await user.click(form().getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('form')).toBeNull()
  })
})

describe('Movimientos tab', () => {
  async function openTab(answers = {}, stock?: object[]) {
    const fetcher = stubStockApi({
      ...(stock && { 'GET /api/v1/stock': json({ items: stock }) }),
      ...answers,
    })
    const user = openPage(<StockPage />, ADJUSTER)
    await screen.findByRole('heading', { name: 'Stock' })
    await user.click(await screen.findByRole('tab', { name: 'Movimientos' }))
    return { fetcher, user }
  }

  const rowsOf = () =>
    within(screen.getByRole('region', { name: 'Tabla de movimientos' }))
      .getAllByRole('row')
      .slice(1)

  it('lists the movements newest first with hour, item, kind, quantity, level, reason and person', async () => {
    await openTab()
    await screen.findByText('Albarán 12')
    const [first, second] = rowsOf().map((row) => within(row))
    expect(first?.getByText('10:30')).toBeTruthy()
    expect(first?.getByText('10/12')).toBeTruthy()
    expect(first?.getByText('Pulpo cocido')).toBeTruthy()
    expect(first?.getByText('Entrada')).toBeTruthy()
    expect(first?.getByText('+2 kg')).toBeTruthy()
    expect(first?.getByText('3,2 kg')).toBeTruthy()
    expect(first?.getByText('Uxía')).toBeTruthy()
    expect(second?.getByText('Merma')).toBeTruthy()
    expect(second?.getByText('−0,5 l')).toBeTruthy()
    expect(second?.getByText('—')).toBeTruthy()
  })

  it('names a movement of an item the list no longer has', async () => {
    await openTab({}, [ACEITE])
    await screen.findByText('Albarán 12')
    expect(within(rowsOf()[0] as HTMLElement).getByText('—')).toBeTruthy()
    expect(within(rowsOf()[0] as HTMLElement).getByText('+2000 ud')).toBeTruthy()
  })

  it('filters by item, kind and days', async () => {
    const path = `/api/v1/stock/movements?stock_item_id=${ACEITE.id}`
    const base = `GET ${path}`
    const { user, fetcher } = await openTab({
      [base]: json({ movements: [MERMA], next_cursor: null }),
      [`${base}&kind=waste`]: json({ movements: [MERMA], next_cursor: null }),
      [`${base}&kind=waste&from=2026-12-01`]: json({ movements: [MERMA], next_cursor: null }),
      [`${base}&kind=waste&from=2026-12-01&to=2026-12-10`]: json({
        movements: [],
        next_cursor: null,
      }),
    })
    await screen.findByText('Albarán 12')
    await user.selectOptions(screen.getByLabelText('Artículo'), 'Aceite de oliva')
    await vi.waitFor(() => expect(screen.queryByText('Albarán 12')).toBeNull())
    await user.selectOptions(screen.getByLabelText('Tipo'), 'waste')
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-12-01' } })
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-12-10' } })
    expect(await screen.findByText('Todavía no hay movimientos.')).toBeTruthy()
    expect(fetcher.mock.calls.map(([url]) => url)).toContain(
      `${path}&kind=waste&from=2026-12-01&to=2026-12-10`,
    )
  })

  it('opens Nuevo movimiento on the first item that tracks stock and shows the new one', async () => {
    let saved = false
    const fetcher = stubStockApi({
      'GET /api/v1/stock/movements': () =>
        json({ movements: saved ? [ENTRADA, MERMA] : [MERMA], next_cursor: null })(),
      'POST /api/v1/stock/movements': () => {
        saved = true
        return json({ movement: ENTRADA, item: PULPO }, 201)()
      },
    })
    const user = openPage(<StockPage />, ADJUSTER)
    await user.click(await screen.findByRole('tab', { name: 'Movimientos' }))
    await screen.findByText('−0,5 l')
    await user.click(screen.getByRole('button', { name: 'Nuevo movimiento' }))
    expect(form().getByLabelText('Artículo')).toHaveProperty('value', PULPO.id)
    expect(within(form().getByLabelText('Artículo')).queryByText('Estrella Galicia')).toBeNull()
    await user.type(form().getByLabelText('Cantidad que entra (kg)'), '2')
    await user.click(form().getByRole('button', { name: 'Guardar entrada' }))
    expect(await screen.findByText('Albarán 12')).toBeTruthy()
    expect(sentBody(fetcher, 'POST', '/api/v1/stock/movements')).toMatchObject({ kind: 'in' })
  })

  it('hides Nuevo movimiento when no item tracks stock', async () => {
    await openTab({}, [{ ...ACEITE, tracking: false }])
    await screen.findByText('Albarán 12')
    expect(screen.queryByRole('button', { name: 'Nuevo movimiento' })).toBeNull()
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
