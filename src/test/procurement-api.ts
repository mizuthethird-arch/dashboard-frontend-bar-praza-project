import { json } from './bar-api'
import { ACEITE, PULPO, RIAS, stubStockApi } from './stock-api'

export const ORDER_LINE = {
  id: 'l1000000-0000-4000-8000-000000000001',
  stock_item_id: PULPO.id,
  name: PULPO.name,
  unit: 'g',
  quantity_milli: 1_800_000,
  received_milli: 0,
  price_cents: 1250,
  received_price_cents: null,
  pack_quantity_milli: 1_000_000,
  over_received: false,
  price_changed: false,
}

export const ORDER = {
  id: 'o1000000-0000-4000-8000-000000000001',
  number: 7,
  status: 'draft',
  supplier_id: RIAS.id,
  supplier_name: RIAS.name,
  supplier_email: RIAS.email,
  supplier_phone: '+34986123114',
  sent_channel: null,
  delivery_date: null,
  message_text: 'Pedido n.º 7\n- Pulpo cocido: 1,8 kg',
  created_at: '2026-12-10T10:00:00.000Z',
  lines: [ORDER_LINE],
}

export const SENT_ORDER = {
  ...ORDER,
  status: 'sent',
  sent_channel: 'whatsapp',
  delivery_date: '2026-12-12',
}
export const ORDERS = '/api/v1/purchase-orders'
export const ORDER_SEND = `${ORDERS}/${ORDER.id}/send`
export const ORDER_RECEIVE = `${ORDERS}/${ORDER.id}/receive`

export const PRICE = {
  stock_item_id: PULPO.id,
  name: PULPO.name,
  unit: 'g',
  supplier_name: RIAS.name,
  price_cents: 1250,
  pack_quantity_milli: 1_000_000,
}

export const INVOICES = '/api/v1/supplier-invoices'
export const UPLOAD_URL = '/bp-invoices/f1?signature=x'

export const INVOICE = {
  id: 'f1000000-0000-4000-8000-000000000001',
  status: 'draft',
  ocr: 'done',
  supplier_name: RIAS.name,
  invoice_number: 'A-12',
  issue_date: '2026-12-09',
  total_cents: 12_100,
  confidence: { supplier_name: 98, invoice_number: 96, issue_date: 58, total_cents: 97 },
  purchase_order_id: null,
  file_name: 'albaran.jpg',
  content_type: 'image/jpeg',
  file_url: '/bp-invoices/f1',
  created_at: '2026-12-10T10:00:00.000Z',
  lines: [
    {
      description: 'Pulpo cocido caja',
      stock_item_id: PULPO.id,
      quantity_milli: 2_000,
      unit_price_cents: 5_000,
      pack_quantity_milli: 5_000_000,
      confidence: 94,
    },
  ],
}

export const UNREAD_INVOICE = {
  ...INVOICE,
  ocr: 'pending',
  supplier_name: null,
  invoice_number: null,
  issue_date: null,
  total_cents: null,
  confidence: { supplier_name: null, invoice_number: null, issue_date: null, total_cents: null },
  file_url: null,
  lines: [],
}

export const INVOICE_AT = `${INVOICES}/${INVOICE.id}`

/** The inventory routes plus the ones of bp-procurement. */
export const stubProcurementApi = (overrides: Parameters<typeof stubStockApi>[0] = {}) =>
  stubStockApi({
    'GET /api/v1/feature-flags': json({ items: [] }),
    [`GET ${ORDERS}`]: json({ items: [] }),
    [`POST ${ORDERS}`]: json(ORDER, 201),
    [`POST ${ORDER_SEND}`]: json(SENT_ORDER),
    [`POST ${ORDER_RECEIVE}`]: json({
      ...ORDER,
      status: 'received',
      lines: [{ ...ORDER_LINE, received_milli: 1_800_000 }],
    }),
    'GET /api/v1/supplier-prices': json({
      items: [
        PRICE,
        {
          ...PRICE,
          stock_item_id: ACEITE.id,
          name: ACEITE.name,
          unit: 'ml',
          supplier_name: null,
          price_cents: null,
          pack_quantity_milli: null,
        },
        {
          ...PRICE,
          stock_item_id: 'pan',
          name: 'Pan',
          unit: 'unit',
          price_cents: null,
          pack_quantity_milli: null,
        },
      ],
    }),
    [`PUT /api/v1/supplier-prices/${PULPO.id}`]: json(PRICE),
    [`GET ${INVOICES}`]: json({ items: [INVOICE] }),
    [`POST ${INVOICES}`]: json({ id: INVOICE.id, upload_url: UPLOAD_URL }, 201),
    [`PUT ${UPLOAD_URL}`]: () => new Response(null, { status: 200 }),
    [`POST ${INVOICE_AT}/read`]: json(INVOICE),
    [`GET ${INVOICE_AT}`]: json(INVOICE),
    [`POST ${INVOICE_AT}/reject`]: json({ ...INVOICE, status: 'rejected' }),
    [`POST ${INVOICE_AT}/confirm`]: json({ ...INVOICE, status: 'confirmed' }),
    ...overrides,
  })

/** The refusal of an API with its code. */
export const refusal = (code: string, status: number) =>
  json({ error: { code, message: 'x' } }, status)
