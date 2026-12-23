// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { json } from '../../../test/bar-api'
import { openPage } from '../../../test/content-page-harness'
import {
  ORDER,
  ORDER_LINE,
  ORDER_RECEIVE,
  ORDER_SEND,
  ORDERS,
  refusal,
  SENT_ORDER,
  stubProcurementApi,
} from '../../../test/procurement-api'
import { ACEITE, PULPO, RIAS, sentBody, SHOPPING_PULPO } from '../../../test/stock-api'
import {
  PROTECTED_ROUTES,
  PURCHASES_INVOICES_ROUTE,
  PURCHASES_PRICES_ROUTE,
  PURCHASES_ROUTE,
  REPORTS_MARGINS_ROUTE,
} from '../../auth/routes'
import { visibleNav } from '../nav'
import { OrdersToSuppliersPage } from './OrdersToSuppliersPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const OWNER = ['procurement.manage', 'stock.adjust']

function open(overrides = {}, permissions = OWNER) {
  const fetcher = stubProcurementApi(overrides)
  return { fetcher, user: openPage(<OrdersToSuppliersPage />, permissions) }
}

const listing = (...orders: object[]) => ({ [`GET ${ORDERS}`]: json({ items: orders }) })
const RECEIVED = {
  ...SENT_ORDER,
  status: 'received',
  lines: [{ ...ORDER_LINE, received_milli: ORDER_LINE.quantity_milli }],
}
const keysOf = (fetcher: ReturnType<typeof stubProcurementApi>, url: string) =>
  fetcher.mock.calls
    .filter(([path, init]) => path === url && init?.method === 'POST')
    .map(([, init]) => (init?.headers as Record<string, string>)['Idempotency-Key'])
const cellsOf = async (code = 'PC-0007') =>
  within((await screen.findByText(code)).closest('tr') as HTMLElement)
    .getAllByRole('cell')
    .map((cell) => cell.textContent)

describe('Compras in the sidebar', () => {
  it('is there for who buys or receives, behind the sign-in', () => {
    for (const permission of OWNER) {
      const item = visibleNav([permission]).find(({ key }) => key === 'purchases')
      expect(item?.href).toBe(PURCHASES_ROUTE)
      for (const page of [
        PURCHASES_INVOICES_ROUTE,
        PURCHASES_PRICES_ROUTE,
        REPORTS_MARGINS_ROUTE,
      ]) {
        expect(item?.pages).toContain(page)
        expect(PROTECTED_ROUTES).toContain(page)
      }
    }
    expect(visibleNav(['orders.view']).some(({ key }) => key === 'purchases')).toBe(false)
  })
})

describe('the table of orders', () => {
  it('shows the number, supplier, lines, total, state and delivery day', async () => {
    open(listing(SENT_ORDER))
    expect(await cellsOf()).toEqual([
      'PC-0007',
      RIAS.name,
      'Pulpo cocido 1,8 kg',
      expect.stringMatching(/^22,50/),
      'Enviado · WhatsApp',
      'sáb 12',
      'Recibir',
    ])
  })

  it.each([
    ['a draft', ORDER, 'Borrador', 'Enviar'],
    ['one sent in an unknown way', { ...SENT_ORDER, sent_channel: null }, 'Enviado', 'Recibir'],
    ['a part', { ...SENT_ORDER, status: 'partially_received' }, 'Recibido en parte', 'Recibir'],
    ['a complete one', RECEIVED, 'Recibido', ''],
    [
      'one with less than asked',
      { ...RECEIVED, lines: [{ ...ORDER_LINE, received_milli: 1_000_000 }] },
      'Recibido con diferencias',
      'Ver',
    ],
  ])('gives %s its state and next step', async (_case, order, state, step) => {
    open(listing(order))
    const cells = await cellsOf()
    expect(cells[4]).toBe(state)
    expect(cells[6]).toBe(step)
  })

  it('counts the total from what came, at the price it came', async () => {
    const line = {
      ...ORDER_LINE,
      received_milli: 1_000_000,
      received_price_cents: 1400,
      price_changed: true,
    }
    open(listing({ ...RECEIVED, lines: [line] }))
    expect((await cellsOf())[3]).toMatch(/^14,00/)
  })

  it('has no total without every price', async () => {
    open(listing({ ...ORDER, lines: [ORDER_LINE, { ...ORDER_LINE, id: 'l2', price_cents: null }] }))
    expect((await cellsOf())[3]).toBe('—')
    cleanup()
    open(listing({ ...ORDER, lines: [{ ...ORDER_LINE, pack_quantity_milli: null }] }))
    expect((await cellsOf())[3]).toBe('—')
  })

  it('lets who only receives see and receive, and nothing else', async () => {
    open(listing(SENT_ORDER, { ...ORDER, id: 'o2', number: 8 }), ['stock.adjust'])
    expect(await screen.findByRole('button', { name: 'Recibir PC-0007' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ver PC-0008' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /lista de la compra/ })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Facturas de proveedor' })).toBeNull()
  })

  it('invites to create the first one, only to who can', async () => {
    const { user } = open()
    await user.click(await screen.findByRole('button', { name: 'Crear pedido' }))
    expect(screen.getByRole('dialog', { name: 'Nuevo pedido desde la lista' })).toBeTruthy()
    cleanup()
    open({}, ['stock.adjust'])
    expect(await screen.findByText('No hay pedidos a proveedores')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Crear pedido' })).toBeNull()
  })

  it('offers to load the orders again, and sends a signed-out visitor to sign in', async () => {
    open(listing({}))
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
    cleanup()
    open({ [`GET ${ORDERS}`]: refusal('unauthorized', 401) })
    expect(await screen.findByText('Login page')).toBeTruthy()
  })
})

describe('creating an order', () => {
  const start = async (overrides = {}) => {
    const opened = open(overrides)
    await opened.user.click(await screen.findByRole('button', { name: /Crear desde lista/ }))
    return opened
  }
  const submit = () => screen.getByRole('button', { name: 'Crear borrador' })

  it('asks one supplier for what is left to buy, and retries with the same key', async () => {
    let tries = 0
    const second = { ...SHOPPING_PULPO, stock_item_id: ACEITE.id, name: ACEITE.name }
    const bought = { ...SHOPPING_PULPO, stock_item_id: 'x', name: 'Sal', bought: true }
    const { fetcher, user } = await start({
      'GET /api/v1/shopping-list': json({ lines: [SHOPPING_PULPO, second, bought] }),
      [`POST ${ORDERS}`]: () => (tries++ ? json(ORDER, 201)() : json({}, 500)()),
    })
    const amount = await screen.findByLabelText('Pedir de Pulpo cocido (kg)')
    expect(screen.getAllByText('1,2 kg / mín. 3 kg')).toHaveLength(2)
    expect(screen.queryByText('Sal')).toBeNull()
    await user.clear(amount)
    await user.type(amount, '6')
    await user.click(submit())
    await screen.findByRole('alert')
    await user.click(submit())
    expect(await screen.findByText('Borrador creado')).toBeTruthy()
    expect(screen.getByText('PC-0007')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(sentBody(fetcher, 'POST', ORDERS)).toEqual({
      supplier_id: RIAS.id,
      lines: [
        { stock_item_id: PULPO.id, quantity_milli: 6_000_000 },
        { stock_item_id: ACEITE.id, quantity_milli: 1_800_000 },
      ],
    })
    const [first, again] = keysOf(fetcher, ORDERS)
    expect(first).toBeTruthy()
    expect(again).toBe(first)
    await user.click(screen.getByRole('button', { name: 'Cerrar aviso' }))
    expect(screen.queryByText('Borrador creado')).toBeNull()
  })

  it('shows only the lines of the chosen supplier', async () => {
    const other = {
      ...SHOPPING_PULPO,
      stock_item_id: ACEITE.id,
      name: ACEITE.name,
      supplier_id: 's2',
      supplier_name: 'Horta',
    }
    const { user } = await start({
      'GET /api/v1/shopping-list': json({ lines: [SHOPPING_PULPO, other] }),
    })
    await user.selectOptions(await screen.findByLabelText('Proveedor'), 'Horta')
    expect(screen.getByText(ACEITE.name)).toBeTruthy()
    expect(screen.queryByText(PULPO.name)).toBeNull()
  })

  it('refuses a wrong amount and an empty order', async () => {
    const { user } = await start()
    const amount = await screen.findByLabelText('Pedir de Pulpo cocido (kg)')
    await user.type(amount, 'x')
    await user.click(submit())
    expect(await screen.findByText('Revisa la cantidad de Pulpo cocido.')).toBeTruthy()
    await user.clear(amount)
    await user.click(submit())
    expect(await screen.findByText('Pide al menos un artículo.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('does not ask again for what an open order has, and does after it is received', async () => {
    await start(listing(ORDER))
    expect(await screen.findByText(/No hay nada que pedir/)).toBeTruthy()
    cleanup()
    await start(listing(RECEIVED))
    expect(await screen.findByLabelText('Pedir de Pulpo cocido (kg)')).toBeTruthy()
  })

  it('offers to load the list again', async () => {
    await start({ 'GET /api/v1/shopping-list': json({}, 500) })
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })
})

describe('sending an order', () => {
  const start = async (order: object = ORDER, overrides = {}) => {
    const opened = open({ ...listing({ ...ORDER, id: 'other', number: 6 }, order), ...overrides })
    await opened.user.click(await screen.findByRole('button', { name: 'Enviar PC-0007' }))
    return opened
  }
  const send = () => screen.getByRole('button', { name: 'Enviar pedido' })

  it.each([
    ['WhatsApp', 'whatsapp'],
    ['Email', 'email'],
    ['Ya lo he enviado yo', 'manual'],
  ])('with %s', async (option, channel) => {
    const { fetcher, user } = await start()
    expect(screen.getByRole('region', { name: 'Mensaje al proveedor' }).textContent).toBe(
      ORDER.message_text,
    )
    await user.selectOptions(screen.getByLabelText('Canal'), option)
    await user.click(send())
    expect(await screen.findByText('Pedido enviado')).toBeTruthy()
    expect(screen.getByText('Enviado · WhatsApp')).toBeTruthy()
    expect(sentBody(fetcher, 'POST', ORDER_SEND)).toEqual({ channel })
  })

  it('sends the day the goods are expected', async () => {
    const { fetcher, user } = await start()
    fireEvent.change(screen.getByLabelText('Entrega prevista'), { target: { value: '2026-12-12' } })
    await user.click(send())
    await screen.findByText('Pedido enviado')
    expect(sentBody(fetcher, 'POST', ORDER_SEND).delivery_date).toBe('2026-12-12')
  })

  it('leaves the text to copy when the provider fails', async () => {
    const { user } = await start(ORDER, { [`POST ${ORDER_SEND}`]: refusal('send_failed', 502) })
    await user.click(send())
    expect(await screen.findByText(/Copia el texto y envíalo tú/)).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Mensaje al proveedor' })).toBeTruthy()
  })

  it('offers only the contacts the supplier has', async () => {
    const { user } = await start({ ...ORDER, supplier_email: null, supplier_phone: null })
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Ya lo he enviado yo',
    ])
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('refuses an answer it does not know', async () => {
    const { user } = await start(ORDER, { [`POST ${ORDER_SEND}`]: json({}) })
    await user.click(send())
    expect(await screen.findByRole('alert')).toBeTruthy()
  })

  it('can send again one that was sent, from its detail', async () => {
    const { user } = open(listing(SENT_ORDER))
    await user.click(await screen.findByRole('button', { name: 'Detalle de PC-0007' }))
    await user.click(screen.getByRole('button', { name: 'Enviar otra vez' }))
    expect((screen.getByLabelText('Entrega prevista') as HTMLInputElement).value).toBe('2026-12-12')
  })
})

describe('receiving an order', () => {
  const second = {
    ...ORDER_LINE,
    id: 'l2',
    name: 'Navajas',
    price_cents: null,
    pack_quantity_milli: null,
  }
  const third = { ...ORDER_LINE, id: 'l3', name: 'Zamburiñas', price_cents: null }
  const start = async (lines: object[] = [ORDER_LINE, second, third]) => {
    const { fetcher, user } = open(listing({ ...SENT_ORDER, lines }))
    await user.click(await screen.findByRole('button', { name: 'Recibir PC-0007' }))
    const form = within(screen.getByRole('form', { name: 'Recibir PC-0007' }))
    const confirm = () => user.click(form.getByRole('button', { name: 'Confirmar recepción' }))
    return { fetcher, user, form, confirm }
  }

  it('warns of what is missing, takes a new price and closes the order', async () => {
    const { fetcher, user, form, confirm } = await start()
    const amount = form.getByLabelText('Recibido de Pulpo cocido (kg)')
    expect((amount as HTMLInputElement).value).toBe('1,8')
    expect(form.queryByText(/^Faltan/)).toBeNull()
    await user.clear(amount)
    await user.type(amount, '1,5')
    const cost = form.getByLabelText('Coste de Pulpo cocido (€)')
    expect((cost as HTMLInputElement).value).toBe('12,50')
    await user.clear(cost)
    await user.type(cost, '13')
    await user.clear(form.getByLabelText('Recibido de Navajas (kg)'))
    await user.clear(form.getByLabelText('Recibido de Zamburiñas (kg)'))
    expect(form.getByRole('status').textContent).toBe(
      'Faltan 0,3 kg de Pulpo cocido, 1,8 kg de Navajas, 1,8 kg de Zamburiñas. Se anotará en el pedido.',
    )
    await user.click(form.getByLabelText('Cerrar el pedido aunque falte algo'))
    await confirm()
    expect(await screen.findByText('Recepción guardada')).toBeTruthy()
    expect(sentBody(fetcher, 'POST', ORDER_RECEIVE)).toEqual({
      lines: [{ line_id: ORDER_LINE.id, quantity_milli: 1_500_000, price_cents: 1300 }],
      close: true,
    })
    expect(keysOf(fetcher, ORDER_RECEIVE)[0]).toBeTruthy()
  })

  it('does not send a price that did not change', async () => {
    const { fetcher, confirm } = await start([ORDER_LINE])
    await confirm()
    await screen.findByText('Recepción guardada')
    expect(sentBody(fetcher, 'POST', ORDER_RECEIVE).lines).toEqual([
      { line_id: ORDER_LINE.id, quantity_milli: 1_800_000 },
    ])
  })

  it('starts from what is still pending', async () => {
    const { form } = await start([{ ...ORDER_LINE, received_milli: 800_000 }])
    const amount = form.getByLabelText('Recibido de Pulpo cocido (kg)') as HTMLInputElement
    expect(amount.value).toBe('1')
    expect(form.getByText('Ya llegó 0,8 kg')).toBeTruthy()
  })

  it('refuses a wrong amount and an empty receipt', async () => {
    const { user, form, confirm } = await start([ORDER_LINE])
    const amount = form.getByLabelText('Recibido de Pulpo cocido (kg)')
    await user.type(amount, 'x')
    await confirm()
    expect(await form.findByText('Revisa la cantidad y el coste de Pulpo cocido.')).toBeTruthy()
    await user.clear(amount)
    await confirm()
    expect(await form.findByText(/Escribe la cantidad de algún artículo/)).toBeTruthy()
    await user.click(form.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('form')).toBeNull()
  })
})

describe('the detail of an order', () => {
  it('flags what came over or under the order and at another price', async () => {
    const over = {
      ...ORDER_LINE,
      received_milli: 2_000_000,
      over_received: true,
      price_changed: true,
      received_price_cents: 1300,
    }
    const under = { ...ORDER_LINE, id: 'l2', price_cents: null, received_milli: 0 }
    const { user } = open(listing({ ...RECEIVED, lines: [over, under] }))
    await user.click(await screen.findByRole('button', { name: 'Ver PC-0007' }))
    expect(screen.getByText('Llegó más de lo pedido')).toBeTruthy()
    expect(screen.getByText('Llegó menos de lo pedido')).toBeTruthy()
    expect(screen.getByText(/Precio distinto: 13,00/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Enviar otra vez' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Volver a la lista' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
