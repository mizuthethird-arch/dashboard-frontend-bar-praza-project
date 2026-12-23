// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openPage } from '../../../test/content-page-harness'
import { ok, refused, stubPanelApi } from '../../../test/panel-api'
import { TipsPage } from './TipsPage'

const POOLS = '/api/v1/tips/pools'
const LIST = `GET ${POOLS}`
const OPEN = {
  id: 'p1',
  period_start: '2026-12-14',
  period_end: '2026-12-20',
  total_cents: 18_640,
  rule: 'hours',
  closed_at: null,
  closed_by_name: null,
  shares: [
    { staff_id: 'a', staff_name: 'Brais Otero', hours: 30, amount_cents: 13_980 },
    { staff_id: 'b', staff_name: 'Iago Lema', hours: 10, amount_cents: 4_660 },
  ],
}
const CLOSED = {
  ...OPEN,
  id: 'p0',
  period_start: '2026-12-07',
  period_end: '2026-12-13',
  rule: 'equal',
  closed_at: '2026-12-14T10:00:00.000Z',
  closed_by_name: 'Ana Ruiz',
}
const list = (...items: object[]) => ok({ items })
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name })

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-23T11:00:00Z'), toFake: ['Date'] })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the tips page', () => {
  it('shows the split an open pool would have', async () => {
    stubPanelApi({ [LIST]: list(OPEN) })
    openPage(<TipsPage />)

    const split = await screen.findByRole('table', { name: 'Reparto lun 14 dic a dom 20 dic' })
    expect(
      within(split).getByRole('row', { name: /^Brais Otero 30 h 75\s% 139,80\s€$/ }),
    ).toBeTruthy()
    expect(screen.getByText('40 h')).toBeTruthy()
    expect(screen.getByText('2 personas')).toBeTruthy()
    expect(screen.getByText('Todavía no se ha repartido ningún bote.')).toBeTruthy()
  })

  it('opens a pool for the week before', async () => {
    const { routes, sent } = stubPanelApi({ [LIST]: list(), [`POST ${POOLS}`]: ok(OPEN, 201) })
    const user = openPage(<TipsPage />)

    await user.click(await screen.findByRole('button', { name: 'Abrir bote' }))
    expect(screen.getByRole('alert').textContent).toBe('Escribe el total del bote en euros.')
    await user.type(screen.getByLabelText('Total (€)'), '186,40')
    routes[LIST] = list({ ...OPEN, shares: [] })
    await user.click(button('Abrir bote'))
    await screen.findByText('Nadie ha fichado horas en este periodo todavía.')
    expect(sent(`POST ${POOLS}`)).toEqual([
      { period_start: '2026-12-14', period_end: '2026-12-20', total_cents: 18_640, rule: 'hours' },
    ])
  })

  it('refuses a period that ends before it starts, and says when it overlaps', async () => {
    const { sent } = stubPanelApi({
      [LIST]: list(),
      [`POST ${POOLS}`]: refused(409, 'period_overlaps'),
    })
    const user = openPage(<TipsPage />)
    await user.type(await screen.findByLabelText('Total (€)'), '10')
    await user.clear(screen.getByLabelText('Hasta'))
    await user.type(screen.getByLabelText('Hasta'), '2026-12-01')
    await user.click(button('Abrir bote'))
    expect(screen.getByRole('alert').textContent).toMatch(/tiene que acabar después/)
    await user.clear(screen.getByLabelText('Desde'))
    await user.type(screen.getByLabelText('Desde'), '2026-12-01')
    await user.click(button('Abrir bote'))
    expect(await screen.findByText('Ya hay un bote con alguno de esos días.')).toBeTruthy()
    expect(sent(`POST ${POOLS}`)).toHaveLength(1)
  })

  it('changes the rule and the total before closing', async () => {
    const PATCH = `PATCH ${POOLS}/p1`
    const { sent } = stubPanelApi({
      [LIST]: list({ ...OPEN, shares: [OPEN.shares[0]] }),
      [PATCH]: ok(OPEN),
    })
    const user = openPage(<TipsPage />)
    expect(await screen.findByText('1 persona')).toBeTruthy()

    await user.click(screen.getByRole('tab', { name: 'A partes iguales' }))
    await screen.findByText('Bote actualizado.')
    const total = screen.getByLabelText('Total del bote (€)')
    await user.clear(total)
    await user.click(button('Guardar total'))
    expect(screen.getByRole('alert').textContent).toBe('Escribe el total del bote en euros.')
    await user.type(total, '200')
    await user.click(button('Guardar total'))
    await waitFor(() => expect(sent(PATCH)).toEqual([{ rule: 'equal' }, { total_cents: 20_000 }]))
  })

  it('closes a pool after a question, and says why it cannot', async () => {
    const CLOSE = `POST ${POOLS}/p1/close`
    const { routes, sent } = stubPanelApi({
      [LIST]: list(OPEN),
      [CLOSE]: refused(409, 'open_entries'),
    })
    const user = openPage(<TipsPage />)
    await user.click(await screen.findByRole('button', { name: 'Cerrar bote y repartir' }))
    const dialog = within(
      screen.getByRole('dialog', { name: '¿Cerrar el bote y repartir 186,40 €?' }),
    )
    await user.click(dialog.getByRole('button', { name: 'Cerrar y repartir' }))
    expect((await dialog.findByRole('alert')).textContent).toMatch(/no ha fichado la salida/)

    routes[CLOSE] = ok(CLOSED)
    routes[LIST] = list(CLOSED)
    await user.click(dialog.getByRole('button', { name: 'Cerrar y repartir' }))
    await screen.findByRole('row', { name: /lun 7 dic a dom 13 dic 186,40 € A partes iguales/ })
    expect(sent(CLOSE)).toHaveLength(2)
  })

  it('keeps the pool open when the question is cancelled', async () => {
    stubPanelApi({ [LIST]: list(OPEN) })
    const user = openPage(<TipsPage />)
    await user.click(await screen.findByRole('button', { name: 'Cerrar bote y repartir' }))
    await user.click(button('Cancelar'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('shows and hides the split of a closed pool', async () => {
    stubPanelApi({ [LIST]: list(CLOSED) })
    const user = openPage(<TipsPage />)
    const show = await screen.findByRole('button', { name: /Ver el reparto/ })
    await user.click(show)
    expect(screen.getByRole('table', { name: 'Reparto lun 7 dic a dom 13 dic' })).toBeTruthy()
    await user.click(show)
    expect(screen.queryByRole('table', { name: /^Reparto/ })).toBeNull()
  })
})
