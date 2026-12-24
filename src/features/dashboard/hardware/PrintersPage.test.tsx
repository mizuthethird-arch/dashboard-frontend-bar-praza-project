// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { openPage } from '../../../test/content-page-harness'
import { ok, refused, stubPanelApi } from '../../../test/panel-api'
import { loadCarta } from '../../catalog/carta-api'
import { PrintersPage } from './PrintersPage'

vi.mock('../../catalog/carta-api', () => ({ loadCarta: vi.fn() }))

const PRINTERS = 'GET /api/v1/printers'
const ADD = 'POST /api/v1/printers'
const STATIONS = 'GET /api/v1/stations'
const SAVE = 'PUT /api/v1/stations'
const PRINTER = {
  id: 'p1',
  name: 'Epson cocina',
  station: 'kitchen',
  bridge_online: true,
  pending_jobs: 0,
  error: null,
}
const COCINA = { id: 'kitchen', name: 'Cocina', kind: 'kitchen' }
const BARRA = { id: 'bar', name: 'Barra', kind: 'bar' }
const SAVED = {
  stations: [COCINA, BARRA],
  routes: [
    { product_id: 'vino', station_id: 'bar' },
    { product_id: 'pulpo', station_id: 'kitchen' },
  ],
}
const CARTA = {
  categories: [
    { id: 'c1', slug: 'vinos', name: 'Vinos' },
    { id: 'c2', slug: 'raciones', name: 'Raciones' },
    { id: 'c3', slug: 'vacia', name: 'Vacía' },
  ],
  items: [
    { id: 'vino', name: 'Albariño', category: 'vinos' },
    { id: 'pulpo', name: 'Pulpo', category: 'raciones' },
    { id: 'pan', name: 'Pan', category: 'raciones' },
  ],
}

function open(routes: Parameters<typeof stubPanelApi>[0] = {}) {
  vi.mocked(loadCarta).mockResolvedValue(CARTA as never)
  const api = stubPanelApi({
    [PRINTERS]: ok({ items: [PRINTER] }),
    [STATIONS]: ok(SAVED),
    [SAVE]: ok(SAVED),
    ...routes,
  })
  return { ...api, user: openPage(<PrintersPage />) }
}
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })
const select = (name: string) => screen.getByLabelText<HTMLSelectElement>(name)

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the printers', () => {
  it('shows where each prints, its queue and its state', async () => {
    open({
      [PRINTERS]: ok({
        items: [
          PRINTER,
          { ...PRINTER, id: 'p2', name: 'Star', station: 'bar', error: 'paper_out' },
          { ...PRINTER, id: 'p3', name: 'Vieja', station: 'patio', bridge_online: false },
          { ...PRINTER, id: 'p4', name: 'Rara', error: 'on_fire', pending_jobs: 2 },
        ],
      }),
    })
    await screen.findByText('Epson cocina')
    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1)
    expect(rows.map((row) => row.textContent)).toEqual([
      'Epson cocinaCocina0ListaQuitar',
      'StarBarra0Sin papelQuitar',
      'Viejapatio0Puente sin conexiónQuitar',
      'RaraCocina2Con un falloQuitar',
    ])
  })

  it('adds a printer and shows its key once', async () => {
    const { sent, user } = open({
      [PRINTERS]: ok({ items: [] }),
      [ADD]: ok({ id: 'p9', name: 'Star', station: 'bar', token: 'secret-key' }, 201),
    })
    await screen.findByText(/Todavía no hay impresoras/)
    await user.click(button('Añadir impresora'))
    const dialog = within(screen.getByRole('dialog', { name: 'Añadir impresora' }))
    await user.click(dialog.getByRole('button', { name: 'Añadir impresora' }))
    expect(dialog.getByRole('alert').textContent).toBe('Escribe un nombre para la impresora.')
    await user.type(dialog.getByLabelText('Nombre'), ' Star ')
    await user.selectOptions(dialog.getByLabelText('Dónde imprime'), 'Barra')
    await user.click(dialog.getByRole('button', { name: 'Añadir impresora' }))
    expect(await dialog.findByText('secret-key')).toBeTruthy()
    expect(sent(ADD)).toEqual([{ name: 'Star', station: 'bar' }])
    await user.click(button('Ya la he copiado'))
    expect(screen.queryByText('secret-key')).toBeNull()
  })

  it('says when the station already has a printer', async () => {
    const { user } = open({ [ADD]: refused(409, 'station_taken') })
    await user.click(await screen.findByRole('button', { name: 'Añadir impresora' }))
    const dialog = within(screen.getByRole('dialog'))
    await user.type(dialog.getByLabelText('Nombre'), 'Star')
    await user.click(dialog.getByRole('button', { name: 'Añadir impresora' }))
    expect((await dialog.findByRole('alert')).textContent).toMatch(/ya tiene impresora/)
    await user.click(dialog.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('removes a printer after a question', async () => {
    const REMOVE = 'DELETE /api/v1/printers/p1'
    const { routes, sent, user } = open({ [REMOVE]: ok() })
    await user.click(await screen.findByRole('button', { name: 'Quitar Epson cocina' }))
    await user.click(button('Cancelar'))
    expect(sent(REMOVE)).toHaveLength(0)
    await user.click(button('Quitar Epson cocina'))
    routes[PRINTERS] = ok({ items: [] })
    await user.click(button('Quitar impresora'))
    expect(await screen.findByText(/Todavía no hay impresoras/)).toBeTruthy()
    expect(sent(REMOVE)).toHaveLength(1)
  })
})

describe('the stations', () => {
  it('sends a whole category to a station and one dish to every screen', async () => {
    const { sent, user } = open()
    expect((await screen.findByLabelText<HTMLSelectElement>('Vinos')).value).toBe('bar')
    expect(select('Raciones').value).toBe('different')
    expect(screen.queryByLabelText('Vacía')).toBeNull()

    await user.selectOptions(select('Raciones'), 'Cocina')
    await user.selectOptions(select('Albariño'), 'Sin estación (todas las pantallas)')
    await user.click(button('Guardar enrutado'))
    expect(await screen.findByText('Estaciones y enrutado guardados.')).toBeTruthy()
    expect(sent(SAVE)).toEqual([
      {
        stations: [COCINA, BARRA],
        routes: [
          { product_id: 'pulpo', station_id: 'kitchen' },
          { product_id: 'pan', station_id: 'kitchen' },
        ],
      },
    ])
  })

  it('adds, renames and removes stations with their routes', async () => {
    const { sent, user } = open()
    await user.click(await screen.findByRole('button', { name: 'Quitar la estación Barra' }))
    await user.click(button('Añadir estación'))
    await user.click(button('Guardar enrutado'))
    expect(screen.getByRole('alert').textContent).toBe('Escribe un nombre para cada estación.')
    expect(button('Quitar la estación 2')).toBeTruthy()
    await user.type(screen.getByLabelText('Estación 2'), 'Terraza')
    await user.selectOptions(screen.getAllByLabelText('Tipo')[1], 'Barra')
    await user.click(button('Guardar enrutado'))
    await waitFor(() => expect(sent(SAVE)).toHaveLength(1))
    expect(sent(SAVE)).toMatchObject([
      {
        stations: [COCINA, { name: 'Terraza', kind: 'bar' }],
        routes: [{ product_id: 'pulpo', station_id: 'kitchen' }],
      },
    ])
  })
})
