// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { json } from '../../../test/bar-api'
import { openPage } from '../../../test/content-page-harness'
import { DETAIL, LIST_URL, ORDER_ID, stubOrdersApi, TIMELINE } from '../../../test/orders-api'
import { OrdersPage } from './OrdersPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const CANCEL = `POST /api/v1/orders/${ORDER_ID}/cancel`
const urls = (fetcher: ReturnType<typeof stubOrdersApi>) => fetcher.mock.calls.map(([url]) => url)
const table = () => within(screen.getByRole('table'))

async function openDetail(permissions?: string[], overrides = {}) {
  const fetcher = stubOrdersApi(overrides)
  const user = openPage(<OrdersPage />, permissions)
  await screen.findByText('Uxía')
  await user.click(screen.getByRole('button', { name: 'Ver pedido 45' }))
  const detail = await screen.findByRole('region', { name: 'Pedido 45' })
  await within(detail).findByText('Pulpo á feira')
  return { user, fetcher, detail: within(detail) }
}

describe('OrdersPage list', () => {
  it('lists the orders of today with number, customer, items, total and status', async () => {
    stubOrdersApi()
    openPage(<OrdersPage />)
    expect(await screen.findByRole('heading', { level: 1, name: 'Pedidos' })).toBeTruthy()
    expect(await screen.findByText('Uxía')).toBeTruthy()
    expect(table().getByText('2× Pulpo, 1× Tortilla')).toBeTruthy()
    expect(table().getByText('Sin nombre')).toBeTruthy()
    expect(table().getByText('NUEVO')).toBeTruthy()
    expect(table().getByText('Recogido')).toBeTruthy()
    expect(table().getAllByText(/24,50/)).toHaveLength(2)
    expect(table().getByText('21:30')).toBeTruthy()
    expect(table().getByText('Sin hora')).toBeTruthy()
  })

  it('labels the cells of its table for the phone cards', async () => {
    stubOrdersApi()
    openPage(<OrdersPage />)
    await screen.findByText('Uxía')
    const table = screen.getByRole('table')
    expect(table.hasAttribute('data-phone-cards')).toBe(true)
    expect(table.style.getPropertyValue('--h1')).toBe('"Nº"')
  })

  it('searches by number or name and filters by date', async () => {
    const fetcher = stubOrdersApi({
      [`GET ${LIST_URL}&q=45`]: json({ data: [], next_cursor: null }),
      'GET /api/v1/orders?period=yesterday&limit=25&q=45': json({ data: [], next_cursor: null }),
    })
    const user = openPage(<OrdersPage />)
    await screen.findByText('Uxía')
    await user.type(screen.getByLabelText('Buscar por número o nombre'), '45')
    await user.click(screen.getByRole('button', { name: 'Buscar' }))
    expect(await screen.findByText('Ningún pedido con «45».')).toBeTruthy()
    await user.selectOptions(screen.getByLabelText('Fecha'), 'yesterday')
    await vi.waitFor(() =>
      expect(urls(fetcher)).toContain('/api/v1/orders?period=yesterday&limit=25&q=45'),
    )
    expect(urls(fetcher)).toContain(`${LIST_URL}&q=45`)
  })

  it('says the period has no orders when nothing is searched', async () => {
    stubOrdersApi({ [`GET ${LIST_URL}`]: json({ data: [], next_cursor: null }) })
    openPage(<OrdersPage />)
    expect(await screen.findByText('No hay pedidos en estas fechas.')).toBeTruthy()
  })

  it('pages forward and back with the cursor', async () => {
    const fetcher = stubOrdersApi()
    const user = openPage(<OrdersPage />)
    await screen.findByText('Uxía')
    const previous = () => screen.getByRole('button', { name: 'Anterior' }) as HTMLButtonElement
    const next = () => screen.getByRole('button', { name: 'Siguiente' }) as HTMLButtonElement
    expect(previous().disabled).toBe(true)
    await user.click(next())
    await vi.waitFor(() => expect(screen.queryByText('Uxía')).toBeNull())
    expect(next().disabled).toBe(true)
    await user.click(previous())
    expect(await screen.findByText('Uxía')).toBeTruthy()
    expect(urls(fetcher)).toContain(`${LIST_URL}&cursor=page2`)
  })

  it('shows a retry when the list fails, and loads again', async () => {
    let calls = 0
    stubOrdersApi({
      [`GET ${LIST_URL}`]: () => {
        calls += 1
        return calls === 1
          ? new Response(null, { status: 500 })
          : json({ data: [], next_cursor: null })()
      },
    })
    const user = openPage(<OrdersPage />)
    await user.click(await screen.findByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('No hay pedidos en estas fechas.')).toBeTruthy()
  })

  it('sends an expired session to the login page', async () => {
    stubOrdersApi({ [`GET ${LIST_URL}`]: json({}, 401) })
    openPage(<OrdersPage />)
    expect(await screen.findByText('Login page')).toBeTruthy()
  })

  it('shows Sin acceso to a visitor without orders.view', async () => {
    stubOrdersApi()
    openPage(<OrdersPage />, ['stock.manage'])
    expect(await screen.findByRole('heading', { level: 1, name: 'Sin acceso' })).toBeTruthy()
  })
})

describe('OrdersPage detail', () => {
  it('shows the lines with notes, the total and the timeline with person and device', async () => {
    const { detail } = await openDetail()
    expect(detail.getByText('Nota: sin pimentón')).toBeTruthy()
    expect(detail.getByText('Tortilla')).toBeTruthy()
    expect(detail.getAllByText(/24,50/).length).toBeGreaterThan(0)
    expect(await detail.findByText('Preparando')).toBeTruthy()
    expect(detail.getByText('Iago · Tablet barra')).toBeTruthy()
    expect(detail.getByText('Cliente')).toBeTruthy()
  })

  it('shows an order without name or pickup time', async () => {
    const { detail } = await openDetail(undefined, {
      [`GET /api/v1/orders/${ORDER_ID}`]: json({ ...DETAIL, customer_name: null, pickup_at: null }),
    })
    expect(detail.getByText('Sin nombre')).toBeTruthy()
    expect(detail.getByText('Sin hora')).toBeTruthy()
  })

  it('closes the detail', async () => {
    const { user, detail } = await openDetail()
    await user.click(detail.getByRole('button', { name: 'Cerrar' }))
    expect(screen.queryByRole('region', { name: 'Pedido 45' })).toBeNull()
  })

  it('says when the order no longer exists', async () => {
    stubOrdersApi({ [`GET /api/v1/orders/${ORDER_ID}`]: () => new Response(null, { status: 404 }) })
    const user = openPage(<OrdersPage />)
    await screen.findByText('Uxía')
    await user.click(screen.getByRole('button', { name: 'Ver pedido 45' }))
    expect(await screen.findByText('Este pedido ya no existe.')).toBeTruthy()
  })

  it('shows the timeline as empty when nothing happened yet', async () => {
    const { detail } = await openDetail(undefined, {
      [`GET /api/v1/orders/${ORDER_ID}/timeline`]: json({ data: [] }),
    })
    expect(await detail.findByText('Todavía sin cambios.')).toBeTruthy()
  })

  it('names system changes, unknown actors and unknown statuses plainly', async () => {
    const { detail } = await openDetail(undefined, {
      [`GET /api/v1/orders/${ORDER_ID}/timeline`]: json({
        data: [
          { ...TIMELINE.data[0], type: 'order.note', to_status: null, actor_kind: 'system' },
          { ...TIMELINE.data[0], to_status: 'weird', actor_kind: 'robot' },
        ],
      }),
    })
    expect(await detail.findByText('Sistema')).toBeTruthy()
    expect(detail.getByText('—')).toBeTruthy()
    expect(detail.getByText('weird')).toBeTruthy()
    expect(detail.getByText('robot')).toBeTruthy()
  })

  it('offers a retry when the timeline fails', async () => {
    let reads = 0
    const { user, detail } = await openDetail(undefined, {
      [`GET /api/v1/orders/${ORDER_ID}/timeline`]: () => {
        reads += 1
        return reads === 1 ? new Response(null, { status: 500 }) : json(TIMELINE)()
      },
    })
    await user.click(await detail.findByRole('button', { name: 'Reintentar' }))
    expect(await detail.findByText('Iago · Tablet barra')).toBeTruthy()
  })

  it('offers a retry when the order fails to load', async () => {
    stubOrdersApi({ [`GET /api/v1/orders/${ORDER_ID}`]: json({}, 500) })
    const user = openPage(<OrdersPage />)
    await screen.findByText('Uxía')
    await user.click(screen.getByRole('button', { name: 'Ver pedido 45' }))
    const detail = within(await screen.findByRole('region', { name: 'Pedido' }))
    expect(await detail.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })

  it('sends an expired session on the detail to the login page', async () => {
    stubOrdersApi({ [`GET /api/v1/orders/${ORDER_ID}`]: json({}, 401) })
    const user = openPage(<OrdersPage />)
    await screen.findByText('Uxía')
    await user.click(screen.getByRole('button', { name: 'Ver pedido 45' }))
    expect(await screen.findByText('Login page')).toBeTruthy()
  })

  it('hides the cancel button without orders.cancel', async () => {
    const { detail } = await openDetail(['orders.view'])
    expect(detail.queryByRole('button', { name: 'Cancelar pedido' })).toBeNull()
  })

  it('hides the cancel button on an order that is already over', async () => {
    const { detail } = await openDetail(undefined, {
      [`GET /api/v1/orders/${ORDER_ID}`]: json({ ...DETAIL, status: 'collected' }),
    })
    expect(detail.queryByRole('button', { name: 'Cancelar pedido' })).toBeNull()
  })
})

describe('OrdersPage cancel', () => {
  it('needs a reason, then cancels and shows the new status', async () => {
    const { user, fetcher, detail } = await openDetail()
    await user.click(detail.getByRole('button', { name: 'Cancelar pedido' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Cancelar el pedido 45' }))
    const confirm = dialog.getByRole('button', {
      name: 'Confirmar cancelación',
    }) as HTMLButtonElement
    expect(confirm.disabled).toBe(true)
    await user.type(dialog.getByLabelText('Motivo'), '  ')
    expect(confirm.disabled).toBe(true)
    await user.type(dialog.getByLabelText('Motivo'), 'No vino')
    await user.click(confirm)
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(await detail.findByText('Cancelado')).toBeTruthy()
    const sent = fetcher.mock.calls.find(([, init]) => init?.method === 'POST')
    expect(sent?.[1]?.body).toBe(JSON.stringify({ reason: 'No vino' }))
  })

  it('asks someone with the permission to approve it when the person may not cancel', async () => {
    const approval = {
      id: 'a1',
      action: 'cancel',
      order_id: ORDER_ID,
      order_number: '45',
      detail: 'No vino',
      requested_by_name: 'Brais',
      created_at: '2026-12-13T12:00:00.000Z',
      expires_at: '2026-12-13T12:10:00.000Z',
    }
    let refuses = true
    const { user, fetcher, detail } = await openDetail(['orders.view', 'orders.take'], {
      'POST /api/v1/approvals': () =>
        refuses
          ? json({ error: { code: 'already_requested' } }, 409)()
          : json({ approval, approvers: [{ id: 's9', name: 'Ana' }] }, 201)(),
      'POST /api/v1/approvals/a1/decide': json({ ...approval, status: 'approved' }),
    })
    await user.click(detail.getByRole('button', { name: 'Pedir cancelación' }))
    await user.type(screen.getByLabelText('Motivo'), 'No vino')
    await user.click(screen.getByRole('button', { name: 'Confirmar cancelación' }))
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Esta acción ya espera una aprobación.',
    )

    refuses = false
    await user.click(screen.getByRole('button', { name: 'Confirmar cancelación' }))
    await user.type(await screen.findByLabelText('PIN de quien aprueba'), '1234')
    const lists = () => urls(fetcher).filter((url) => url === LIST_URL).length
    const before = lists()
    await user.click(screen.getByRole('button', { name: 'Aprobar' }))
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(lists()).toBeGreaterThan(before)
  })

  it.each([['orders.take'], ['orders.cancel']])(
    'says why a ticket of the staff cannot be cancelled to a person with %s',
    async (permission) => {
      const { detail } = await openDetail(['orders.view', permission], {
        [`GET /api/v1/orders/${ORDER_ID}`]: json({ ...DETAIL, status: 'open' }),
      })
      expect(detail.getByText(/Un ticket del personal no se cancela entero/)).toBeTruthy()
      expect(detail.queryByRole('button', { name: /cancel/i })).toBeNull()
    },
  )

  it('closes the approval that is not wanted any more', async () => {
    const { user, detail } = await openDetail(['orders.view', 'orders.take'], {
      'POST /api/v1/approvals': json({}, 500),
    })
    await user.click(detail.getByRole('button', { name: 'Pedir cancelación' }))
    await user.type(screen.getByLabelText('Motivo'), 'No vino')
    await user.click(screen.getByRole('button', { name: 'Confirmar cancelación' }))
    expect((await screen.findByRole('alert')).textContent).toBe(
      'No se pudo cancelar el pedido. Inténtalo de nuevo.',
    )
  })

  it('closes the dialog without sending on Volver and on Escape', async () => {
    const { user, fetcher, detail } = await openDetail()
    await user.click(detail.getByRole('button', { name: 'Cancelar pedido' }))
    await user.click(screen.getByRole('button', { name: 'Volver' }))
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await user.click(detail.getByRole('button', { name: 'Cancelar pedido' }))
    await user.keyboard('{Escape}')
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(fetcher.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
  })

  it('reloads the order and says it changed when the cancel conflicts', async () => {
    let reads = 0
    const { user, detail } = await openDetail(undefined, {
      [`GET /api/v1/orders/${ORDER_ID}`]: () => {
        reads += 1
        return json(reads === 1 ? DETAIL : { ...DETAIL, status: 'collected' })()
      },
      [CANCEL]: json({ error: { code: 'invalid_transition' } }, 409),
    })
    await user.click(detail.getByRole('button', { name: 'Cancelar pedido' }))
    await user.type(screen.getByLabelText('Motivo'), 'No vino')
    await user.click(screen.getByRole('button', { name: 'Confirmar cancelación' }))
    expect(
      await detail.findByText('El pedido cambió mientras tanto. Ahora está: Recogido.'),
    ).toBeTruthy()
    expect(detail.getByRole('status')).toBeTruthy()
    expect(detail.queryByRole('button', { name: 'Cancelar pedido' })).toBeNull()
  })

  it('keeps the dialog open with the reason when the cancel fails', async () => {
    const { user } = await openDetail(undefined, { [CANCEL]: json({}, 500) })
    await user.click(screen.getByRole('button', { name: 'Cancelar pedido' }))
    await user.type(screen.getByLabelText('Motivo'), 'No vino')
    await user.click(screen.getByRole('button', { name: 'Confirmar cancelación' }))
    expect((await screen.findByRole('alert')).textContent).toBe(
      'No se pudo cancelar el pedido. Inténtalo de nuevo.',
    )
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('reads the timeline again after a cancel', async () => {
    const { user, fetcher, detail } = await openDetail()
    await user.click(detail.getByRole('button', { name: 'Cancelar pedido' }))
    await user.type(screen.getByLabelText('Motivo'), 'No vino')
    await user.click(screen.getByRole('button', { name: 'Confirmar cancelación' }))
    await detail.findByText('Cancelado')
    const timelineReads = urls(fetcher).filter((url) => url.endsWith('/timeline')).length
    expect(timelineReads).toBeGreaterThan(1)
    expect(TIMELINE.data.length).toBe(2)
  })

  it('shows the choices of a dish before its note', async () => {
    const [pulpo, tortilla] = DETAIL.items
    const items = [{ ...pulpo, modifiers: [{ name: 'Dulce' }] }, tortilla]
    const { detail } = await openDetail(undefined, {
      [`GET /api/v1/orders/${ORDER_ID}`]: json({ ...DETAIL, items }),
    })
    const choice = detail.getByText('+ Dulce')
    expect(choice.compareDocumentPosition(detail.getByText('Nota: sin pimentón'))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
  })
})
