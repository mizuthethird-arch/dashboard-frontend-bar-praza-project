// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { openPage } from '../../../test/content-page-harness'
import { ok, refused, stubPanelApi } from '../../../test/panel-api'
import { PromosPage } from './PromosPage'
import { ReviewsPage } from './ReviewsPage'

const LIST = 'GET /api/v1/promotions'
const CREATE = 'POST /api/v1/promotions'
const REVIEWS = 'GET /api/v1/feedback'
const PROMO = {
  id: 'p1',
  code: 'DERBI10',
  kind: 'percent',
  value: 10,
  min_basket_cents: 1500,
  starts_at: null,
  ends_at: null,
  max_redemptions: 100,
  per_customer_limit: 1,
  redemptions: 7,
}
const REVIEW = {
  id: 'r1',
  order_id: 'o1',
  order_number: 41,
  rating: 5,
  comment: 'Todo riquísimo',
  created_at: '2026-12-22T21:00:00.000Z',
}
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the promo codes', () => {
  it('lists the codes with their uses', async () => {
    const open = { ...PROMO, id: 'p2', code: 'FIN', min_basket_cents: 0, max_redemptions: null }
    stubPanelApi({ [LIST]: ok({ items: [PROMO, open] }) })
    openPage(<PromosPage />)
    expect(
      await screen.findByRole('row', { name: 'DERBI10 10 % mín. 15,00 € sin fin 7 / 100 Activo' }),
    ).toBeTruthy()
    expect(screen.getByRole('row', { name: 'FIN 10 % — sin fin 7 / — Activo' })).toBeTruthy()
  })

  it('creates a code, and says when it is taken', async () => {
    const { routes, sent } = stubPanelApi({
      [LIST]: ok({ items: [] }),
      [CREATE]: refused(409, 'code_taken'),
    })
    const user = openPage(<PromosPage />)
    await screen.findByText('Sin códigos promocionales')
    await user.click(button('Crear código'))
    const create = () => user.click(screen.getAllByRole('button', { name: 'Crear código' })[1])
    await create()
    expect(screen.getByRole('alert').textContent).toMatch(/de 3 a 40/)
    await user.type(screen.getByLabelText(/^Código/), 'derbi')
    await user.selectOptions(screen.getByLabelText('Tipo'), 'Importe fijo')
    await user.type(screen.getByLabelText('Valor (€)'), '2')
    await create()
    expect(await screen.findByText('Ya hay un código con ese nombre.')).toBeTruthy()

    routes[CREATE] = ok(PROMO, 201)
    routes[LIST] = ok({ items: [PROMO] })
    await create()
    expect(await screen.findByRole('row', { name: /DERBI10/ })).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(sent(CREATE).at(-1)).toMatchObject({ code: 'DERBI', kind: 'fixed', value: 200 })
  })

  it('closes the form without creating', async () => {
    const { sent } = stubPanelApi({ [LIST]: ok({ items: [] }) })
    const user = openPage(<PromosPage />)
    await user.click(await screen.findByRole('button', { name: 'Crear código' }))
    await user.click(button('Cancelar'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(sent(CREATE)).toHaveLength(0)
  })
})

describe('the reviews', () => {
  it('shows the average and each rating, and moves between pages', async () => {
    const bad = { ...REVIEW, id: 'r2', order_number: 40, rating: 2, comment: null }
    const { routes, queries } = stubPanelApi({
      [REVIEWS]: ok({ items: [REVIEW, bad], next_cursor: 'older' }),
    })
    const user = openPage(<ReviewsPage />)
    expect(await screen.findByRole('row', { name: /5 de 5 #41 «Todo riquísimo»/ })).toBeTruthy()
    expect(screen.getByRole('row', { name: /2 de 5 #40 —/ })).toBeTruthy()
    expect(screen.getByText('3,5')).toBeTruthy()
    expect(button('Más nuevas').disabled).toBe(true)

    routes[REVIEWS] = ok({ items: [{ ...REVIEW, order_number: 12 }], next_cursor: null })
    await user.click(button('Más antiguas'))
    expect(await screen.findByRole('row', { name: /#12/ })).toBeTruthy()
    expect(button('Más antiguas').disabled).toBe(true)
    await user.click(button('Más nuevas'))
    await vi.waitFor(() => expect(queries(REVIEWS)).toEqual(['', 'cursor=older', '']))
  })

  it('says when there are none yet', async () => {
    stubPanelApi({ [REVIEWS]: ok({ items: [], next_cursor: null }) })
    openPage(<ReviewsPage />)
    expect(await screen.findByText('Aún no hay valoraciones')).toBeTruthy()
  })
})
