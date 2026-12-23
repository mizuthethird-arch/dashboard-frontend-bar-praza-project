// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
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
import { PROTECTED_ROUTES, PURCHASES_ROUTE } from '../../auth/routes'
import { visibleNav } from '../nav'
import { PurchasesPage } from './PurchasesPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const OWNER = ['procurement.manage', 'stock.adjust']

function open(overrides = {}, permissions = OWNER) {
  const fetcher = stubProcurementApi(overrides)
  return { fetcher, user: openPage(<PurchasesPage />, permissions) }
}

const listing = (...orders: object[]) => ({ [`GET ${ORDERS}`]: json({ items: orders }) })
const keysOf = (fetcher: ReturnType<typeof stubProcurementApi>, url: string) =>
  fetcher.mock.calls
    .filter(([path, init]) => path === url && init?.method === 'POST')
    .map(([, init]) => (init?.headers as Record<string, string>)['Idempotency-Key'])

describe('Compras in the sidebar', () => {
  it('is there for who buys or receives, behind the sign-in', () => {
    for (const permission of OWNER) {
      expect(visibleNav([permission]).find(({ key }) => key === 'purchases')?.href).toBe(
        PURCHASES_ROUTE,
      )
    }
    expect(visibleNav(['orders.view']).some(({ key }) => key === 'purchases')).toBe(false)
    expect(PROTECTED_ROUTES).toContain(PURCHASES_ROUTE)
  })
})

describe('the tabs of Compras', () => {
  it('shows only the orders to who just receives', async () => {
    open(listing(SENT_ORDER), ['stock.adjust'])
    expect(await screen.findByRole('button', { name: 'Recibir mercancía' })).toBeTruthy()
    expect(screen.getAllByRole('tab')).toHaveLength(1)
    expect(screen.queryByText('Desde la lista de compra')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Ya lo he enviado yo' })).toBeNull()
  })

  it('says when every feature is off', async () => {
    const flags = ['purchase_orders', 'margins', 'supplier_invoices'].map((key) => ({
      key: `procurement.${key}`,
      enabled: false,
    }))
    open({ 'GET /api/v1/feature-flags': json({ items: flags }) })
    expect(await screen.findByText('Las compras están desactivadas.')).toBeTruthy()
  })
})

describe('creating an order', () => {
  it('makes one per supplier from what is left to buy, and retries with the same key', async () => {
    let tries = 0
    const second = { ...SHOPPING_PULPO, stock_item_id: ACEITE.id, name: ACEITE.name }
    const bought = { ...SHOPPING_PULPO, stock_item_id: 'x', bought: true }
    const { fetcher, user } = open({
      'GET /api/v1/shopping-list': json({ lines: [SHOPPING_PULPO, second, bought] }),
      [`POST ${ORDERS}`]: () => (tries++ ? json(ORDER, 201)() : json({}, 500)()),
    })
    const create = await screen.findByRole('button', { name: `Crear pedido a ${RIAS.name}` })
    expect(screen.getByText('2 artículos')).toBeTruthy()
    expect(screen.getByText('Todavía no hay pedidos.')).toBeTruthy()
    await user.click(create)
    await screen.findByRole('alert')
    await user.click(create)
    expect(await screen.findByText('Pedido n.º 7 · Mariscos Rías')).toBeTruthy()
    expect(sentBody(fetcher, 'POST', ORDERS)).toEqual({
      supplier_id: RIAS.id,
      lines: [
        { stock_item_id: PULPO.id, quantity_milli: 1_800_000 },
        { stock_item_id: ACEITE.id, quantity_milli: 1_800_000 },
      ],
    })
    const [first, again] = keysOf(fetcher, ORDERS)
    expect(first).toBeTruthy()
    expect(again).toBe(first)
  })

  it('does not offer again what an open order has, and does after it is received', async () => {
    open(listing(ORDER))
    expect(await screen.findByText(/No hay nada que pedir/)).toBeTruthy()
    cleanup()
    open(listing({ ...ORDER, status: 'received' }))
    expect(await screen.findByText('1 artículo')).toBeTruthy()
  })

  it('offers to load again the list and the orders', async () => {
    open({ 'GET /api/v1/shopping-list': json({}, 500) })
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
    cleanup()
    open({ [`GET ${ORDERS}`]: json({ items: [{}] }) })
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })
})

describe('sending an order', () => {
  it.each([
    ['Enviar por correo', 'email', 'Pedido enviado por correo.'],
    ['Enviar por WhatsApp', 'whatsapp', 'Pedido enviado por WhatsApp.'],
    ['Ya lo he enviado yo', 'manual', 'Pedido marcado como enviado.'],
  ])('with "%s"', async (button, channel, done) => {
    const { fetcher, user } = open(listing({ ...ORDER, id: 'other', number: 6 }, ORDER))
    const card = within(await screen.findByRole('region', { name: /Pedido n.º 7/ }))
    await user.click(card.getByRole('button', { name: button }))
    expect(await card.findByText(done)).toBeTruthy()
    expect(card.getByText('Enviado')).toBeTruthy()
    expect(sentBody(fetcher, 'POST', ORDER_SEND)).toEqual({ channel })
  })

  it('leaves the text to copy when the provider fails', async () => {
    const { user } = open({
      ...listing(ORDER),
      [`POST ${ORDER_SEND}`]: refusal('send_failed', 502),
    })
    await user.click(await screen.findByRole('button', { name: 'Enviar por correo' }))
    expect(await screen.findByText(/Copia el texto y envíalo tú/)).toBeTruthy()
    const text = screen.getByLabelText('Texto del pedido') as HTMLTextAreaElement
    await user.click(text)
    expect(text.value).toBe(ORDER.message_text)
  })

  it('offers only the contacts the supplier has', async () => {
    open(listing({ ...ORDER, supplier_email: null, supplier_phone: null }))
    expect(await screen.findByRole('button', { name: 'Ya lo he enviado yo' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Enviar por/ })).toBeNull()
  })

  it('refuses an answer it does not know', async () => {
    const { user } = open({ ...listing(ORDER), [`POST ${ORDER_SEND}`]: json({}) })
    await user.click(await screen.findByRole('button', { name: 'Enviar por correo' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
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
  const start = async (overrides = {}) => {
    const { fetcher, user } = open({
      ...listing({ ...SENT_ORDER, lines: [ORDER_LINE, second] }),
      ...overrides,
    })
    await user.click(await screen.findByRole('button', { name: 'Recibir mercancía' }))
    const form = within(screen.getByRole('form', { name: 'Recibir pedido n.º 7' }))
    return { fetcher, user, form }
  }

  it('takes a part with a new price and closes the order', async () => {
    const { fetcher, user, form } = await start()
    const amount = form.getByLabelText('Ha llegado de Pulpo cocido (kg)')
    expect((amount as HTMLInputElement).value).toBe('1,8')
    await user.clear(amount)
    await user.type(amount, '1,5')
    await user.type(form.getByLabelText(/Precio nuevo de Pulpo cocido/), '13')
    await user.clear(form.getByLabelText('Ha llegado de Navajas (kg)'))
    await user.click(form.getByLabelText('Cerrar el pedido aunque falte algo'))
    await user.click(form.getByRole('button', { name: 'Guardar lo recibido' }))
    expect(await screen.findByText('Recibido', { selector: 'span' })).toBeTruthy()
    expect(sentBody(fetcher, 'POST', ORDER_RECEIVE)).toEqual({
      lines: [{ line_id: ORDER_LINE.id, quantity_milli: 1_500_000, price_cents: 1300 }],
      close: true,
    })
    expect(keysOf(fetcher, ORDER_RECEIVE)[0]).toBeTruthy()
  })

  it('refuses a wrong amount and an empty receipt', async () => {
    const { user, form } = await start()
    const pulpo = form.getByLabelText('Ha llegado de Pulpo cocido (kg)')
    await user.type(pulpo, 'x')
    await user.click(form.getByRole('button', { name: 'Guardar lo recibido' }))
    expect(await form.findByText('Revisa la cantidad y el precio de Pulpo cocido.')).toBeTruthy()
    await user.clear(pulpo)
    await user.clear(form.getByLabelText('Ha llegado de Navajas (kg)'))
    await user.click(form.getByRole('button', { name: 'Guardar lo recibido' }))
    expect(await form.findByText(/Escribe la cantidad de algún artículo/)).toBeTruthy()
    await user.click(form.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('form')).toBeNull()
  })

  it('flags what came over the order and at another price', async () => {
    const line = {
      ...ORDER_LINE,
      received_milli: 2_000_000,
      over_received: true,
      price_changed: true,
      received_price_cents: 1300,
    }
    open(listing({ ...ORDER, status: 'partially_received', lines: [line] }))
    expect(await screen.findByText('Llegó más de lo pedido')).toBeTruthy()
    expect(screen.getByText(/Precio distinto: 13,00/)).toBeTruthy()
    expect(screen.getByText('Recibido en parte')).toBeTruthy()
  })
})

describe('the purchase prices', () => {
  const openPrices = async (overrides = {}) => {
    const { fetcher, user } = open(overrides)
    await user.click(await screen.findByRole('tab', { name: 'Precios' }))
    return { fetcher, user }
  }

  it('saves the price and what the pack holds', async () => {
    const { fetcher, user } = await openPrices()
    const price = await screen.findByLabelText('Precio de Pulpo cocido (€)')
    const pack = screen.getByLabelText('Contenido de Pulpo cocido (kg)')
    expect((screen.getByLabelText('Contenido de Pan (ud)') as HTMLInputElement).value).toBe('1')
    expect(screen.getByText('Sin proveedor')).toBeTruthy()
    await user.clear(price)
    await user.type(price, '60')
    await user.clear(pack)
    await user.type(pack, '5')
    await user.click(screen.getByRole('button', { name: 'Guardar precio de Pulpo cocido' }))
    expect(await screen.findByText(/Precio de Pulpo cocido guardado/)).toBeTruthy()
    expect(sentBody(fetcher, 'PUT', `/api/v1/supplier-prices/${PULPO.id}`)).toEqual({
      price_cents: 6000,
      pack_quantity_milli: 5_000_000,
    })
  })

  it('refuses an empty price and an empty pack', async () => {
    const { user } = await openPrices()
    await user.click(await screen.findByRole('button', { name: 'Guardar precio de Pan' }))
    expect(await screen.findByText('Revisa el precio y el contenido de Pan.')).toBeTruthy()
    const pack = screen.getByLabelText('Contenido de Pulpo cocido (kg)')
    await user.clear(pack)
    await user.type(pack, '0')
    await user.click(screen.getByRole('button', { name: 'Guardar precio de Pulpo cocido' }))
    expect(await screen.findByText(/Revisa el precio y el contenido de Pulpo cocido/)).toBeTruthy()
  })

  it('says when the stock is empty', async () => {
    await openPrices({ 'GET /api/v1/supplier-prices': json({ items: [] }) })
    expect(await screen.findByText('Todavía no hay artículos en el stock.')).toBeTruthy()
  })
})
