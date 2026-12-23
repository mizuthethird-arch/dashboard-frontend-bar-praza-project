// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { json } from '../../../test/bar-api'
import { openPage } from '../../../test/content-page-harness'
import {
  INVOICE,
  INVOICE_AT,
  INVOICES,
  ORDER,
  ORDERS,
  refusal,
  stubProcurementApi,
  UNREAD_INVOICE,
  UPLOAD_URL,
} from '../../../test/procurement-api'
import { ACEITE, PULPO, sentBody } from '../../../test/stock-api'
import { InvoicesPage } from './InvoicesPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const photo = new File(['x'], 'factura.jpg', { type: 'image/jpeg' })

async function open(overrides = {}) {
  const fetcher = stubProcurementApi(overrides)
  const user = openPage(<InvoicesPage />, ['procurement.manage', 'stock.adjust'])
  const input = await screen.findByLabelText('Subir factura')
  const upload = (files: File[]) => fireEvent.change(input, { target: { files } })
  return { fetcher, user, upload }
}

const type = async (
  user: Awaited<ReturnType<typeof open>>['user'],
  label: string,
  value: string,
) => {
  const field = screen.getByLabelText(label)
  await user.clear(field)
  if (value) await user.type(field, value)
}

const confirm = () => screen.getByRole('button', { name: 'Aceptar y contabilizar' })

describe('uploading an invoice', () => {
  it('sends the photo to the storage, reads it and confirms the corrected draft', async () => {
    const { fetcher, user, upload } = await open()
    upload([photo])
    expect(await screen.findByRole('form', { name: 'Factura de proveedor' })).toBeTruthy()
    expect(sentBody(fetcher, 'POST', INVOICES)).toEqual({
      content_type: 'image/jpeg',
      bytes: 1,
      file_name: 'factura.jpg',
    })
    expect(fetcher.mock.calls.find(([url]) => url === UPLOAD_URL)?.[1]?.body).toBe(photo)
    expect(
      ((await screen.findByLabelText('Contenido por unidad (kg)')) as HTMLInputElement).value,
    ).toBe('5')
    await type(user, 'Precio por unidad (€)', '52')
    await user.click(screen.getByRole('button', { name: 'Añadir línea' }))
    const concepts = screen.getAllByLabelText('Concepto')
    await user.type(concepts[1], 'Portes')
    await user.type(screen.getAllByLabelText('Precio por unidad (€)')[1], '4')
    await user.click(confirm())
    await vi.waitFor(() => expect(screen.queryByRole('form')).toBeNull())
    expect(sentBody(fetcher, 'POST', `${INVOICE_AT}/confirm`)).toEqual({
      supplier_name: 'Mariscos Rías',
      invoice_number: 'A-12',
      issue_date: '2026-12-09',
      total_cents: 12_100,
      purchase_order_id: null,
      lines: [
        {
          description: 'Pulpo cocido caja',
          stock_item_id: PULPO.id,
          quantity_milli: 2_000,
          unit_price_cents: 5_200,
          pack_quantity_milli: 5_000_000,
        },
        {
          description: 'Portes',
          stock_item_id: null,
          quantity_milli: 1_000,
          unit_price_cents: 400,
        },
      ],
    })
  })

  it('leaves an empty draft to fill in by hand when it cannot be read', async () => {
    const { user, upload } = await open({
      [`POST ${INVOICE_AT}/read`]: json({ ...UNREAD_INVOICE, ocr: 'failed' }),
    })
    upload([photo])
    expect(await screen.findByText(/No se pudo leer la factura/)).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Descargar el archivo' })).toBeNull()
    await screen.findByRole('option', { name: ACEITE.name })
    await user.selectOptions(screen.getByLabelText('Artículo del stock'), ACEITE.name)
    const pack = screen.getByLabelText('Contenido por unidad (l)') as HTMLInputElement
    expect(pack.value).toBe('1')
    await type(user, 'Contenido por unidad (l)', '5')
    expect(pack.value).toBe('5')
  })

  it('refuses another kind of file and does nothing without one', async () => {
    const { fetcher, upload } = await open()
    upload([])
    upload([new File(['x'], 'a.txt', { type: 'text/plain' })])
    expect(await screen.findByText(/tiene que ser una foto/)).toBeTruthy()
    expect(fetcher.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
  })

  it.each([
    ['the ticket is unknown', { [`POST ${INVOICES}`]: json({}, 201) }],
    ['the storage refuses it', { [`PUT ${UPLOAD_URL}`]: json({}, 403) }],
    ['the storage is down', { [`PUT ${UPLOAD_URL}`]: () => Promise.reject(new TypeError('x')) }],
    ['the file did not arrive', { [`POST ${INVOICE_AT}/read`]: refusal('file_missing', 409) }],
  ])('says it when %s', async (_case, overrides) => {
    const { upload } = await open(overrides)
    upload([photo])
    expect(await screen.findByRole('alert')).toBeTruthy()
  })
})

describe('the invoices already uploaded', () => {
  it('opens a confirmed one only to look at it', async () => {
    const done = { ...INVOICE, status: 'confirmed' }
    const { user } = await open({
      [`GET ${INVOICES}`]: json({ items: [done] }),
      [`GET ${INVOICE_AT}`]: json(done),
    })
    expect(await screen.findByText('Aceptada')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Abrir albaran.jpg' }))
    expect(
      (await screen.findByRole('link', { name: 'Descargar el archivo' })).getAttribute('href'),
    ).toBe(INVOICE.file_url)
    expect(screen.queryByRole('button', { name: 'Aceptar y contabilizar' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(screen.queryByRole('form')).toBeNull()
  })

  it('reads one that was never read', async () => {
    const { fetcher, user } = await open({ [`GET ${INVOICES}`]: json({ items: [UNREAD_INVOICE] }) })
    expect(await screen.findByText('Sin leer')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Abrir albaran.jpg' }))
    await screen.findByRole('form', { name: 'Factura de proveedor' })
    expect(fetcher.mock.calls.some(([url]) => url === `${INVOICE_AT}/read`)).toBe(true)
  })

  it('says when there are none', async () => {
    await open({ [`GET ${INVOICES}`]: json({ items: [] }) })
    expect(await screen.findByText('Todavía no hay facturas.')).toBeTruthy()
  })
})

describe('the inbox', () => {
  it.each([
    ['one to check', INVOICE, 'Revisar · 1 campo'],
    [
      'one with a doubtful line too',
      { ...INVOICE, lines: [{ ...INVOICE.lines[0], confidence: 40 }] },
      'Revisar · 2 campos',
    ],
    [
      'one read well',
      { ...INVOICE, confidence: { ...INVOICE.confidence, issue_date: 90 } },
      'Revisar',
    ],
    ['one that cannot be read', { ...UNREAD_INVOICE, ocr: 'failed' }, /^Ilegible/],
    ['a rejected one', { ...INVOICE, status: 'rejected' }, 'Rechazada'],
  ])('gives %s its state', async (_case, invoice, words) => {
    await open({ [`GET ${INVOICES}`]: json({ items: [invoice] }) })
    expect(await screen.findByText(words)).toBeTruthy()
  })

  it('names a file without a name by its day', async () => {
    await open({ [`GET ${INVOICES}`]: json({ items: [{ ...INVOICE, file_name: null }] }) })
    expect(await screen.findByText('Factura del 10/12/2026')).toBeTruthy()
  })

  it('offers to load it again, and sends a signed-out visitor to sign in', async () => {
    await open({ [`GET ${INVOICES}`]: json({ items: [{}] }) })
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
    cleanup()
    stubProcurementApi({ [`GET ${INVOICES}`]: refusal('unauthorized', 401) })
    openPage(<InvoicesPage />, ['procurement.manage'])
    expect(await screen.findByText('Login page')).toBeTruthy()
  })
})

describe('checking the draft', () => {
  const openDraft = async (overrides = {}) => {
    const opened = await open(overrides)
    await opened.user.click(await screen.findByRole('button', { name: 'Abrir albaran.jpg' }))
    await screen.findByRole('form', { name: 'Factura de proveedor' })
    return opened
  }

  it.each([
    ['Total', 'mucho', 'El total es un importe en euros, como 121,00.'],
    ['Cantidad', '0', 'Revisa los datos de la línea 1.'],
    ['Contenido por unidad (kg)', '0', 'Revisa los datos de la línea 1.'],
    ['Contenido por unidad (kg)', 'x', 'Revisa los datos de la línea 1.'],
    ['Precio por unidad (€)', '', 'Revisa los datos de la línea 1.'],
    ['Concepto', '', 'Revisa los datos de la línea 1.'],
  ])('refuses %s as "%s"', async (label, value, words) => {
    const { user } = await openDraft()
    await screen.findByLabelText('Contenido por unidad (kg)')
    await type(user, label, value)
    await user.click(confirm())
    expect(await screen.findByText(words)).toBeTruthy()
  })

  it('sends the corrected header', async () => {
    const { fetcher, user } = await openDraft()
    await screen.findByLabelText('Contenido por unidad (kg)')
    await type(user, 'Proveedor', 'Rías SL')
    await type(user, 'Nº factura', 'B-1')
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2026-12-08' } })
    await user.click(confirm())
    await vi.waitFor(() => expect(screen.queryByRole('form')).toBeNull())
    expect(sentBody(fetcher, 'POST', `${INVOICE_AT}/confirm`)).toMatchObject({
      supplier_name: 'Rías SL',
      invoice_number: 'B-1',
      issue_date: '2026-12-08',
    })
  })

  it('points at what the reading is not sure of until it is checked', async () => {
    const { user } = await openDraft()
    expect(screen.getByText('1 campo con confianza baja: revisa Fecha.')).toBeTruthy()
    expect(screen.getByText('58 %')).toBeTruthy()
    expect(screen.getAllByText('OK')).toHaveLength(3)
    await user.click(screen.getByRole('button', { name: 'Fecha: corregido' }))
    expect(screen.queryByText(/confianza baja/)).toBeNull()
    expect(screen.getAllByText('OK')).toHaveLength(4)
  })

  it('takes a field as checked once it is changed', async () => {
    const { user } = await openDraft({
      [`GET ${INVOICE_AT}`]: json({
        ...INVOICE,
        confidence: { ...INVOICE.confidence, issue_date: 90, total_cents: 40 },
      }),
    })
    expect(screen.getByText('1 campo con confianza baja: revisa Total.')).toBeTruthy()
    await user.type(screen.getByLabelText('Total'), '0')
    expect(screen.queryByText(/confianza baja/)).toBeNull()
  })

  it('shows the photo beside the fields, and only a link for a PDF', async () => {
    await openDraft()
    const photoShown = screen.getByRole('img', { name: 'Foto de la factura' })
    expect(photoShown.getAttribute('src')).toBe(INVOICE.file_url)
    cleanup()
    await openDraft({
      [`GET ${INVOICE_AT}`]: json({ ...INVOICE, content_type: 'application/pdf' }),
    })
    expect(screen.queryByRole('img', { name: 'Foto de la factura' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Descargar el archivo' })).toBeTruthy()
  })

  it('links the order the goods came from', async () => {
    const sent = { ...ORDER, status: 'sent' }
    const { fetcher, user } = await openDraft({
      [`GET ${ORDERS}`]: json({ items: [sent, { ...ORDER, id: 'o2', number: 8 }] }),
    })
    await screen.findByRole('option', { name: /PC-0007/ })
    expect(screen.queryByRole('option', { name: /PC-0008/ })).toBeNull()
    await user.selectOptions(screen.getByLabelText('Pedido vinculado'), ORDER.id)
    await screen.findByLabelText('Contenido por unidad (kg)')
    await user.click(confirm())
    expect(await screen.findByText('Factura aceptada')).toBeTruthy()
    expect(sentBody(fetcher, 'POST', `${INVOICE_AT}/confirm`).purchase_order_id).toBe(ORDER.id)
    await user.click(screen.getByRole('button', { name: 'Cerrar aviso' }))
    expect(screen.queryByText('Factura aceptada')).toBeNull()
  })

  it('rejects an invoice', async () => {
    const { fetcher, user } = await openDraft()
    await user.click(screen.getByRole('button', { name: 'Rechazar' }))
    expect(await screen.findByText('Factura rechazada')).toBeTruthy()
    expect(fetcher.mock.calls.some(([url]) => url === `${INVOICE_AT}/reject`)).toBe(true)
    expect(screen.queryByRole('form')).toBeNull()
  })

  it('needs at least one line', async () => {
    const { user } = await openDraft()
    await user.click(screen.getByRole('button', { name: 'Quitar línea 1' }))
    await user.click(confirm())
    expect(await screen.findByText('La factura necesita al menos una línea.')).toBeTruthy()
  })

  it('does not lose the stock item of a line when the stock cannot be loaded', async () => {
    const { user } = await openDraft({ 'GET /api/v1/stock': json({}, 500) })
    expect(await screen.findByText(/No se pudieron cargar los artículos/)).toBeTruthy()
    await user.click(confirm())
    expect(await screen.findByText('Revisa los datos de la línea 1.')).toBeTruthy()
  })
})
