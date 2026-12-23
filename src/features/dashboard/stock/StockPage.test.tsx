// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { json } from '../../../test/bar-api'
import { openPage } from '../../../test/content-page-harness'
import { ACEITE, ESTRELLA, PULPO, RIAS, sentBody, stubStockApi } from '../../../test/stock-api'
import { StockPage } from './StockPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const MANAGER = ['stock.adjust', 'stock.manage']
const table = () => within(screen.getByRole('table'))
const conflict = (code: string) => json({ error: { code, message: 'x' } }, 409)

describe('StockPage inventory', () => {
  it('lists every item with its level, minimum, state and dishes', async () => {
    const sal = { ...ACEITE, id: 'i4', name: 'Sal', tracking: false }
    stubStockApi({ 'GET /api/v1/stock': json({ items: [PULPO, ACEITE, ESTRELLA, sal] }) })
    openPage(<StockPage />, MANAGER)
    expect(await screen.findByRole('heading', { name: 'Stock' })).toBeTruthy()
    expect(await screen.findByText('Pulpo cocido')).toBeTruthy()
    expect(table().getByText('1,2 kg')).toBeTruthy()
    expect(table().getByText('3 kg')).toBeTruthy()
    expect(table().getByText('Pulpo á feira')).toBeTruthy()
    expect(table().getAllByText('Bajo mínimo')).toHaveLength(1)
    expect(table().getByText('Justo')).toBeTruthy()
    expect(table().getByText('Archivado')).toBeTruthy()
    expect(table().getByText('No se controla')).toBeTruthy()
    expect(screen.getByText('4 artículos · 1 bajo mínimo')).toBeTruthy()
  })

  it('shows only the items under their minimum', async () => {
    stubStockApi()
    const user = openPage(<StockPage />, MANAGER)
    await screen.findByText('Pulpo cocido')
    await user.selectOptions(screen.getByLabelText('Nivel'), 'below')
    expect(screen.queryByText('Aceite de oliva')).toBeNull()
    expect(screen.getByText('Pulpo cocido')).toBeTruthy()
  })

  it('opens the item in a drawer with the dishes that use it, and closes it with Escape', async () => {
    stubStockApi()
    const user = openPage(<StockPage />, MANAGER)
    await user.click(await screen.findByRole('button', { name: 'Editar Pulpo cocido' }))
    const drawer = within(screen.getByRole('dialog', { name: 'Pulpo cocido' }))
    expect(drawer.getByText('Se usa en')).toBeTruthy()
    expect(drawer.getByText('Pulpo á feira (250 g · 130 g)')).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('says in the drawer when no dish uses the item, and closes with the cross', async () => {
    stubStockApi()
    const user = openPage(<StockPage />, MANAGER)
    await user.click(await screen.findByRole('button', { name: 'Editar Aceite de oliva' }))
    const drawer = within(screen.getByRole('dialog', { name: 'Aceite de oliva' }))
    expect(drawer.getByText('Ningún plato lo usa todavía.')).toBeTruthy()
    await user.click(drawer.getByRole('button', { name: 'Cerrar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('opens a new item in a drawer', async () => {
    stubStockApi()
    const user = openPage(<StockPage />, MANAGER)
    await screen.findByText('Pulpo cocido')
    await user.click(screen.getByRole('button', { name: 'Nuevo artículo' }))
    expect(screen.getByRole('dialog', { name: 'Nuevo artículo' })).toBeTruthy()
  })

  it('goes to the count from Hacer recuento', async () => {
    stubStockApi()
    const user = openPage(<StockPage />, ['stock.adjust'])
    await screen.findByText('Pulpo cocido')
    await user.click(screen.getByRole('button', { name: 'Hacer recuento' }))
    expect(screen.getByRole('tab', { name: 'Recuento' }).getAttribute('aria-selected')).toBe('true')
    expect(screen.queryByRole('button', { name: 'Hacer recuento' })).toBeNull()
  })

  it('says when there are no items yet', async () => {
    stubStockApi({ 'GET /api/v1/stock': json({ items: [] }) })
    openPage(<StockPage />, MANAGER)
    expect(await screen.findByText('Todavía no hay artículos.')).toBeTruthy()
  })

  it('creates an item in kg with a supplier', async () => {
    const fetcher = stubStockApi()
    const user = openPage(<StockPage />, MANAGER)
    await screen.findByText('Pulpo cocido')
    await user.click(screen.getByRole('button', { name: 'Nuevo artículo' }))
    const form = within(screen.getByRole('form', { name: 'Nuevo artículo' }))
    await user.type(form.getByLabelText('Nombre'), 'Pan')
    await user.selectOptions(form.getByLabelText('Unidad'), 'g')
    await user.type(form.getByLabelText('Mínimo (kg)'), '2,5')
    await user.selectOptions(form.getByLabelText('Proveedor'), 'Mariscos Rías')
    await user.click(form.getByRole('button', { name: 'Guardar' }))
    await vi.waitFor(() =>
      expect(screen.queryByRole('form', { name: 'Nuevo artículo' })).toBeNull(),
    )
    expect(sentBody(fetcher, 'POST', '/api/v1/stock/items')).toEqual({
      name: 'Pan',
      unit: 'g',
      min_level_milli: 2_500_000,
      tracking: true,
      supplier_id: PULPO.supplier_id,
    })
  })

  it('refuses a minimum that is not a number before sending', async () => {
    const fetcher = stubStockApi()
    const user = openPage(<StockPage />, MANAGER)
    await screen.findByText('Pulpo cocido')
    await user.click(screen.getByRole('button', { name: 'Nuevo artículo' }))
    const form = within(screen.getByRole('form', { name: 'Nuevo artículo' }))
    await user.type(form.getByLabelText('Nombre'), 'Pan')
    await user.type(form.getByLabelText('Mínimo (ud)'), 'muchos')
    await user.click(form.getByRole('button', { name: 'Guardar' }))
    expect(await form.findByText('El mínimo es un número de 0 en adelante.')).toBeTruthy()
    expect(fetcher.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
  })

  it('says when the name is already used, and closes on Cancelar', async () => {
    stubStockApi({ 'POST /api/v1/stock/items': conflict('duplicate_name') })
    const user = openPage(<StockPage />, MANAGER)
    await screen.findByText('Pulpo cocido')
    await user.click(screen.getByRole('button', { name: 'Nuevo artículo' }))
    const form = within(screen.getByRole('form', { name: 'Nuevo artículo' }))
    await user.type(form.getByLabelText('Nombre'), 'Pulpo cocido')
    await user.type(form.getByLabelText('Mínimo (ud)'), '1')
    await user.click(form.getByRole('button', { name: 'Guardar' }))
    expect(await form.findByText('Ya hay un artículo con ese nombre.')).toBeTruthy()
    await user.click(form.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('form', { name: 'Nuevo artículo' })).toBeNull()
  })

  it('edits the minimum, tracking and archive of an item', async () => {
    const fetcher = stubStockApi()
    const user = openPage(<StockPage />, MANAGER)
    await screen.findByText('Pulpo cocido')
    await user.click(screen.getByRole('button', { name: 'Editar Pulpo cocido' }))
    const form = within(screen.getByRole('form', { name: 'Editar artículo' }))
    expect((form.getByLabelText('Nombre') as HTMLInputElement).value).toBe('Pulpo cocido')
    const minimum = form.getByLabelText('Mínimo (kg)')
    await user.clear(minimum)
    await user.type(minimum, '4')
    await user.click(form.getByLabelText('Controlar stock'))
    await user.click(form.getByLabelText('Archivar'))
    await user.selectOptions(form.getByLabelText('Proveedor'), '')
    await user.click(form.getByRole('button', { name: 'Guardar' }))
    await vi.waitFor(() =>
      expect(screen.queryByRole('form', { name: 'Editar artículo' })).toBeNull(),
    )
    expect(sentBody(fetcher, 'PATCH', `/api/v1/stock/items/${PULPO.id}`)).toEqual({
      name: 'Pulpo cocido',
      unit: 'g',
      min_level_milli: 4_000_000,
      tracking: false,
      supplier_id: null,
      archived: true,
      barcode: null,
    })
  })

  it('says why the unit cannot change once the item holds stock', async () => {
    stubStockApi({ [`PATCH /api/v1/stock/items/${PULPO.id}`]: conflict('unit_locked') })
    const user = openPage(<StockPage />, MANAGER)
    await screen.findByText('Pulpo cocido')
    await user.click(screen.getByRole('button', { name: 'Editar Pulpo cocido' }))
    const form = within(screen.getByRole('form', { name: 'Editar artículo' }))
    await user.selectOptions(form.getByLabelText('Unidad'), 'ml')
    await user.click(form.getByRole('button', { name: 'Guardar' }))
    expect(
      await form.findByText('No se puede cambiar la unidad de un artículo con existencias.'),
    ).toBeTruthy()
  })

  it('shows a refused save as an error', async () => {
    stubStockApi({ 'POST /api/v1/stock/items': () => new Response(null, { status: 500 }) })
    const user = openPage(<StockPage />, MANAGER)
    await screen.findByText('Pulpo cocido')
    await user.click(screen.getByRole('button', { name: 'Nuevo artículo' }))
    const form = within(screen.getByRole('form', { name: 'Nuevo artículo' }))
    await user.type(form.getByLabelText('Nombre'), 'Pan')
    await user.type(form.getByLabelText('Mínimo (ud)'), '1')
    await user.click(form.getByRole('button', { name: 'Guardar' }))
    expect(await form.findByText('El servidor no ha podido responder.')).toBeTruthy()
  })

  it('shows Sin acceso to a visitor without a stock permission', async () => {
    stubStockApi()
    openPage(<StockPage />, ['orders.view'])
    expect(await screen.findByRole('heading', { level: 1, name: 'Sin acceso' })).toBeTruthy()
  })

  it('reads only, without the write buttons, for stock.adjust alone', async () => {
    stubStockApi()
    openPage(<StockPage />, ['stock.adjust'])
    await screen.findByText('Pulpo cocido')
    expect(screen.queryByRole('button', { name: 'Nuevo artículo' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Editar Pulpo cocido' })).toBeNull()
  })

  it('shows a failure with a retry, and sends a lost session to the login', async () => {
    stubStockApi({ 'GET /api/v1/stock': () => new Response(null, { status: 500 }) })
    openPage(<StockPage />, MANAGER)
    expect(await screen.findByRole('button', { name: /reintentar/i })).toBeTruthy()
    cleanup()
    stubStockApi({ 'GET /api/v1/stock': () => new Response(null, { status: 401 }) })
    openPage(<StockPage />, MANAGER)
    expect(await screen.findByText('Login page')).toBeTruthy()
  })
})

describe('StockPage suppliers', () => {
  it('lists the suppliers and adds one', async () => {
    const fetcher = stubStockApi()
    const user = openPage(<StockPage />, MANAGER)
    await screen.findByText('Pulpo cocido')
    await user.click(screen.getByRole('tab', { name: 'Proveedores' }))
    expect(await screen.findByText('Mariscos Rías')).toBeTruthy()
    expect(screen.getByText('+34 986 123 114')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Nuevo proveedor' }))
    const form = within(screen.getByRole('form', { name: 'Nuevo proveedor' }))
    await user.type(form.getByLabelText('Nombre'), 'Panadería')
    await user.type(form.getByLabelText('Teléfono'), '600 111 222')
    await user.type(form.getByLabelText('Correo'), 'pan@pan.test')
    await user.type(form.getByLabelText('Notas'), 'Cada mañana')
    await user.click(form.getByRole('button', { name: 'Guardar proveedor' }))
    await vi.waitFor(() =>
      expect(screen.queryByRole('form', { name: 'Nuevo proveedor' })).toBeNull(),
    )
    expect(sentBody(fetcher, 'POST', '/api/v1/suppliers')).toEqual({
      name: 'Panadería',
      phone: '600 111 222',
      email: 'pan@pan.test',
      notes: 'Cada mañana',
    })
  })

  it('sends only the name when the rest is empty, and checks the email first', async () => {
    const fetcher = stubStockApi()
    const user = openPage(<StockPage />, MANAGER)
    await screen.findByText('Pulpo cocido')
    await user.click(screen.getByRole('tab', { name: 'Proveedores' }))
    await user.click(await screen.findByRole('button', { name: 'Nuevo proveedor' }))
    const form = within(screen.getByRole('form', { name: 'Nuevo proveedor' }))
    await user.type(form.getByLabelText('Nombre'), 'Panadería')
    await user.type(form.getByLabelText('Correo'), 'no-vale')
    await user.click(form.getByRole('button', { name: 'Guardar proveedor' }))
    expect(await form.findByText('El correo no parece válido')).toBeTruthy()
    await user.clear(form.getByLabelText('Correo'))
    await user.click(form.getByRole('button', { name: 'Guardar proveedor' }))
    await vi.waitFor(() =>
      expect(sentBody(fetcher, 'POST', '/api/v1/suppliers')).toEqual({ name: 'Panadería' }),
    )
  })

  it('says when the supplier name is already used, and when there are none', async () => {
    stubStockApi({
      'GET /api/v1/suppliers': json({ items: [] }),
      'POST /api/v1/suppliers': conflict('duplicate_name'),
    })
    const user = openPage(<StockPage />, MANAGER)
    await screen.findByText('Pulpo cocido')
    await user.click(screen.getByRole('tab', { name: 'Proveedores' }))
    expect(await screen.findByText('Todavía no hay proveedores.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Nuevo proveedor' }))
    const form = within(screen.getByRole('form', { name: 'Nuevo proveedor' }))
    await user.type(form.getByLabelText('Nombre'), 'Mariscos Rías')
    await user.click(form.getByRole('button', { name: 'Guardar proveedor' }))
    expect(await form.findByText('Ya hay un proveedor con ese nombre.')).toBeTruthy()
    await user.click(form.getByRole('button', { name: 'Cancelar' }))
    await user.click(screen.getByRole('tab', { name: 'Inventario' }))
    expect(await screen.findByText('Pulpo cocido')).toBeTruthy()
  })
  it('shows a supplier without contact data, and a refused save as an error', async () => {
    stubStockApi({
      'GET /api/v1/suppliers': json({
        items: [{ ...RIAS, phone: null, email: null, notes: null }],
      }),
      'POST /api/v1/suppliers': () => new Response(null, { status: 500 }),
    })
    const user = openPage(<StockPage />, MANAGER)
    await screen.findByText('Pulpo cocido')
    await user.click(screen.getByRole('tab', { name: 'Proveedores' }))
    expect(await screen.findByText('Mariscos Rías')).toBeTruthy()
    expect(within(screen.getByRole('table')).getAllByText('—')).toHaveLength(3)
    await user.click(screen.getByRole('button', { name: 'Nuevo proveedor' }))
    const form = within(screen.getByRole('form', { name: 'Nuevo proveedor' }))
    await user.type(form.getByLabelText('Nombre'), 'Panadería')
    await user.click(form.getByRole('button', { name: 'Guardar proveedor' }))
    expect(await form.findByText('El servidor no ha podido responder.')).toBeTruthy()
  })

  it('shows a failed supplier list, and still opens a new item without suppliers', async () => {
    stubStockApi({ 'GET /api/v1/suppliers': () => new Response(null, { status: 500 }) })
    const user = openPage(<StockPage />, MANAGER)
    await screen.findByText('Pulpo cocido')
    await user.click(screen.getByRole('button', { name: 'Nuevo artículo' }))
    const form = within(screen.getByRole('form', { name: 'Nuevo artículo' }))
    expect(form.getAllByRole('option', { name: 'Sin proveedor' })).toHaveLength(1)
    await user.click(screen.getByRole('tab', { name: 'Proveedores' }))
    expect(await screen.findByRole('button', { name: /reintentar/i })).toBeTruthy()
  })
})
