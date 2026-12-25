// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { ApiError } from '../../shared/api/errors'
import { CatalogPage } from './CatalogPage'
import {
  loadCarta,
  loadDishForm,
  loadDailyPicks,
  saveCategoryOrder,
  saveDailyPicks,
  saveDish,
  setAvailability,
} from './carta-api'
import type { DishForm } from './dish-form'

vi.mock('./carta-api', () => ({
  loadCarta: vi.fn(),
  loadDishForm: vi.fn(),
  loadDailyPicks: vi.fn(),
  saveCategoryOrder: vi.fn(),
  saveDailyPicks: vi.fn(),
  saveDish: vi.fn(),
  setAvailability: vi.fn(),
}))
vi.mock('./ModifiersTab', () => ({
  ModifiersTab: ({ dishes }: { dishes: { name: string }[] }) => (
    <p>{`grupos para ${dishes.map((dish) => dish.name).join(', ')}`}</p>
  ),
}))
vi.mock('./BundlesTab', () => ({ BundlesTab: () => <p>menús del bar</p> }))
vi.mock('./PriceRulesTab', () => ({
  PriceRulesTab: ({ categories }: { categories: { name: string }[] }) => (
    <p>{`reglas para ${categories.map((category) => category.name).join(', ')}`}</p>
  ),
}))
vi.mock('./DishModifiersCard', () => ({
  DishModifiersCard: ({ onManage }: { onManage?: () => void }) => (
    <button type="button" onClick={onManage}>
      Gestionar grupos de modificadores
    </button>
  ),
}))

/** The full dish, as loadDishForm returns it when the owner opens it. */
const fullDish: Record<string, DishForm> = {
  d1: {
    category: 'raciones',
    name: 'Pulpo á feira',
    translations: {
      gl: { name: 'Polbo á feira', description: '' },
      en: { name: '', description: '' },
      pt: { name: '', description: '' },
    },
    description: 'Con aceite de oliva',
    badge: 'nuevo',
    variants: [{ name: 'Ración', price: '11,00' }],
    allergens: [{ code: 'moluscos', may_contain: false }],
    channel: 'all',
    photoUrl: null,
  },
  d2: {
    category: 'postres',
    name: 'Flan',
    translations: {
      gl: { name: '', description: '' },
      en: { name: '', description: '' },
      pt: { name: '', description: '' },
    },
    description: '',
    badge: '',
    variants: [
      { name: 'Media', price: '3,50' },
      { name: 'Entera', price: '5,00' },
    ],
    allergens: null,
    channel: 'hidden',
    photoUrl: null,
  },
}

const carta = {
  categories: [
    { id: 'c1', slug: 'raciones', name: 'Raciones', sort: 0, count: 1 },
    { id: 'c2', slug: 'postres', name: 'Postres', sort: 1, count: 1 },
  ],
  items: [
    {
      id: 'd1',
      name: 'Pulpo á feira',
      category: 'raciones',
      prices_cents: [1100],
      allergens: ['moluscos'],
      allergens_confirmed: true,
      photo: null,
      is_available: true,
      badge: 'nuevo',
      channel_visibility: ['app', 'bar'],
    },
    {
      id: 'd2',
      name: 'Flan',
      category: 'postres',
      prices_cents: [350, 500],
      allergens: [],
      allergens_confirmed: true,
      photo: null,
      is_available: false,
      badge: null,
      channel_visibility: [],
    },
    {
      id: 'd3',
      name: 'Tortilla',
      category: 'raciones',
      prices_cents: [900],
      allergens: ['huevo'],
      allergens_confirmed: true,
      photo: null,
      is_available: true,
      badge: null,
      channel_visibility: ['app'],
    },
  ],
}

const inTemporada = () => within(screen.getByRole('group', { name: /Temporada/ }))
const inDeLaCasa = () => within(screen.getByRole('group', { name: /De la casa/ }))
const openToday = () => fireEvent.click(screen.getByRole('tab', { name: 'Hoy en la barra' }))
const openCategory = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const handleOf = (name: string) =>
  screen.getByRole('button', { name: `Arrastrar para reordenar ${name}` })

const renderPage = async () => {
  render(<CatalogPage />, { wrapper: MemoryRouter })
  await screen.findByRole('heading', { level: 1, name: 'Carta' })
}

describe('CatalogPage', () => {
  beforeEach(() => {
    vi.mocked(loadCarta).mockReset().mockResolvedValue(carta)
    vi.mocked(loadDishForm)
      .mockReset()
      .mockImplementation(async (id) => fullDish[id] as DishForm)
    vi.mocked(loadDailyPicks).mockReset().mockResolvedValue([])
    vi.mocked(saveCategoryOrder).mockReset().mockResolvedValue(undefined)
    vi.mocked(saveDailyPicks).mockReset().mockResolvedValue(null)
    vi.mocked(saveDish).mockReset().mockResolvedValue('d3')
    vi.mocked(setAvailability).mockReset().mockResolvedValue(null)
  })

  afterEach(cleanup)

  it('lists the dishes of the first category with prices, allergens and availability', async () => {
    await renderPage()
    expect(screen.getByRole('button', { name: 'Pulpo á feira' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Tortilla' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Flan' })).toBeNull()
    expect(screen.getByText('11,00 €')).toBeTruthy()
    expect(screen.getByText('Moluscos')).toBeTruthy()
    const switches = screen.getAllByRole('switch')
    expect(switches.map((box) => box.getAttribute('aria-checked'))).toEqual(['true', 'true'])
  })

  it('labels the cells of its table for the phone cards', async () => {
    await renderPage()
    const table = screen.getByRole('table')
    expect(table.hasAttribute('data-phone-cards')).toBe(true)
    expect(table.style.getPropertyValue('--h1')).toBe('"Plato"')
  })

  it('shows the dishes of another category when it is picked', async () => {
    await renderPage()
    openCategory('Postres')
    expect(screen.getByText('3,50 € · 5,00 €')).toBeTruthy()
    expect(
      screen.getByRole('switch', { name: 'Disponible: Flan' }).getAttribute('aria-checked'),
    ).toBe('false')
    expect(screen.getByText('1 plato agotado en Postres.')).toBeTruthy()
  })

  it('filters the dishes by name, availability, channel and allergen', async () => {
    await renderPage()
    fireEvent.change(screen.getByLabelText('Buscar plato'), { target: { value: 'tort' } })
    expect(screen.queryByRole('button', { name: 'Pulpo á feira' })).toBeNull()
    fireEvent.change(screen.getByLabelText('Buscar plato'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Visible en'), { target: { value: 'bar' } })
    expect(screen.getByText('No hay platos con estos filtros.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Visible en'), { target: { value: 'all' } })
    fireEvent.change(screen.getByLabelText('Alérgeno'), { target: { value: 'moluscos' } })
    expect(screen.queryByRole('button', { name: 'Pulpo á feira' })).toBeNull()
    fireEvent.change(screen.getByLabelText('Alérgeno'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Disponibilidad'), { target: { value: 'soldout' } })
    expect(screen.getByText('No hay platos con estos filtros.')).toBeTruthy()
  })

  it('turns a dish off and back on through the availability box', async () => {
    await renderPage()
    fireEvent.click(screen.getByRole('switch', { name: 'Disponible: Pulpo á feira' }))
    await waitFor(() => expect(setAvailability).toHaveBeenCalledWith('d1', false))
  })

  it('moves a category up and writes the new order', async () => {
    await renderPage()
    fireEvent.keyDown(handleOf('Postres'), { key: 'ArrowUp', altKey: true })
    await waitFor(() =>
      expect(saveCategoryOrder).toHaveBeenCalledWith([
        expect.objectContaining({ slug: 'postres' }),
        expect.objectContaining({ slug: 'raciones' }),
      ]),
    )
  })

  it('moves a category by dragging it onto another and writes the new order', async () => {
    await renderPage()
    const raciones = screen.getByText('Raciones').closest('li') as HTMLElement
    const postres = screen.getByText('Postres').closest('li') as HTMLElement
    fireEvent.dragStart(raciones)
    fireEvent.dragOver(postres)
    fireEvent.drop(postres)
    await waitFor(() =>
      expect(saveCategoryOrder).toHaveBeenCalledWith([
        expect.objectContaining({ slug: 'postres' }),
        expect.objectContaining({ slug: 'raciones' }),
      ]),
    )
  })

  it('ignores a drop with no dragged category and a drop on the same place', async () => {
    await renderPage()
    const raciones = screen.getByText('Raciones').closest('li') as HTMLElement
    fireEvent.drop(raciones)
    fireEvent.dragStart(raciones)
    fireEvent.drop(raciones)
    await screen.findByRole('heading', { level: 1, name: 'Carta' })
    expect(saveCategoryOrder).not.toHaveBeenCalled()
  })

  it('moves a category down and writes the new order', async () => {
    await renderPage()
    fireEvent.keyDown(handleOf('Raciones'), { key: 'ArrowDown', altKey: true })
    await waitFor(() =>
      expect(saveCategoryOrder).toHaveBeenCalledWith([
        expect.objectContaining({ slug: 'postres' }),
        expect.objectContaining({ slug: 'raciones' }),
      ]),
    )
  })

  it('takes a special off the list when it is unchecked again', async () => {
    await renderPage()
    openToday()
    const box = inTemporada().getByLabelText('Tortilla') as HTMLInputElement
    fireEvent.click(box)
    fireEvent.click(box)
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Hoy en la barra' }))
    await waitFor(() => expect(saveDailyPicks).toHaveBeenCalledWith('', []))
  })

  it('reloads the carta after a dish is saved', async () => {
    await renderPage()
    vi.mocked(loadCarta).mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'Editar Pulpo á feira' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(loadCarta).toHaveBeenCalledTimes(1))
    expect(await screen.findByRole('heading', { level: 1, name: 'Carta' })).toBeTruthy()
  })

  it('does not move a category past the ends, or without Alt', async () => {
    await renderPage()
    fireEvent.keyDown(handleOf('Raciones'), { key: 'ArrowUp', altKey: true })
    fireEvent.keyDown(handleOf('Raciones'), { key: 'ArrowDown' })
    fireEvent.keyDown(handleOf('Postres'), { key: 'ArrowDown', altKey: true })
    expect(saveCategoryOrder).not.toHaveBeenCalled()
  })

  it('opens an empty form for a new dish and returns to the list on cancel', async () => {
    await renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Añadir plato' }))
    expect(screen.getByRole('heading', { name: 'Nuevo plato' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Carta' })).toBeTruthy()
  })

  it('opens an empty category for a new dish when the carta has no categories', async () => {
    vi.mocked(loadCarta).mockResolvedValue({ categories: [], items: [] })
    await renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Añadir plato' }))
    expect((screen.getByLabelText('Categoría') as HTMLSelectElement).value).toBe('')
  })

  it('opens a public dish with its full detail and allergens confirmed', async () => {
    await renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Editar Pulpo á feira' }))
    expect(loadDishForm).toHaveBeenCalledWith('d1')
    expect(((await screen.findByLabelText('Descripción')) as HTMLInputElement).value).toBe(
      'Con aceite de oliva',
    )
    expect((screen.getByLabelText('Nombre del precio 1') as HTMLInputElement).value).toBe('Ración')
    expect(screen.getByText('Alérgenos confirmados.')).toBeTruthy()
  })

  it('opens a hidden dish with its allergens unknown', async () => {
    await renderPage()
    openCategory('Postres')
    fireEvent.click(screen.getByRole('button', { name: 'Editar Flan' }))
    expect(await screen.findByText('Alérgenos sin confirmar: el plato no se publica.')).toBeTruthy()
  })

  it('keeps the carta on screen with an error when a dish cannot be loaded', async () => {
    vi.mocked(loadDishForm).mockRejectedValue(new ApiError('server'))
    await renderPage()
    openCategory('Postres')
    fireEvent.click(screen.getByRole('button', { name: 'Editar Flan' }))
    expect(await screen.findByText('El servidor no ha podido responder.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Editar Flan' })).toBeTruthy()
  })

  it('saves Hoy en la barra with the plato del día and the chosen specials', async () => {
    await renderPage()
    openToday()
    fireEvent.change(screen.getByLabelText('Plato del día'), { target: { value: 'd1' } })
    fireEvent.click(inTemporada().getByLabelText('Tortilla'))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Hoy en la barra' }))
    await waitFor(() =>
      expect(saveDailyPicks).toHaveBeenCalledWith('', [
        { kind: 'plato_del_dia', product_id: 'd1', note: '' },
        { kind: 'temporada', product_id: 'd3', note: '' },
      ]),
    )
    expect(await screen.findByText('Hoy en la barra guardado.')).toBeTruthy()
  })

  it('saves a de la casa dish with its note, on the day that was chosen', async () => {
    await renderPage()
    openToday()
    fireEvent.change(screen.getByLabelText(/^Día/), { target: { value: '2026-12-08' } })
    await waitFor(() => expect(loadDailyPicks).toHaveBeenLastCalledWith('2026-12-08'))
    fireEvent.click(inDeLaCasa().getByLabelText('Tortilla'))
    fireEvent.change(screen.getByLabelText('Nota de Tortilla en de la casa'), {
      target: { value: 'Con cebolla' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Hoy en la barra' }))
    await waitFor(() =>
      expect(saveDailyPicks).toHaveBeenCalledWith('2026-12-08', [
        { kind: 'de_la_casa', product_id: 'd3', note: 'Con cebolla' },
      ]),
    )
  })

  it('shows the picks saved for the day and lets the owner write the plato note', async () => {
    vi.mocked(loadDailyPicks).mockResolvedValue([
      { kind: 'plato_del_dia', product_id: 'd1', note: 'Solo hoy' },
    ])
    await renderPage()
    openToday()
    expect((screen.getByLabelText('Plato del día') as HTMLSelectElement).value).toBe('d1')
    fireEvent.change(screen.getByLabelText('Nota del plato del día'), {
      target: { value: 'Fresco' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Hoy en la barra' }))
    await waitFor(() =>
      expect(saveDailyPicks).toHaveBeenCalledWith('', [
        { kind: 'plato_del_dia', product_id: 'd1', note: 'Fresco' },
      ]),
    )
  })

  it('shows the placeholder of the design for a dish without photo, and the photo when it has one', async () => {
    vi.mocked(loadCarta).mockResolvedValue({
      ...carta,
      items: carta.items.map((item) =>
        item.id === 'd1'
          ? { ...item, photo: { url: '/media/a.webp', thumb_url: '/media/a-thumb.webp' } }
          : item,
      ),
    })
    await renderPage()
    const photo = document.querySelector('img[src="/media/a-thumb.webp"]')
    expect(photo?.getAttribute('alt')).toBe('')
    expect(screen.queryByRole('img', { name: 'Pulpo á feira' })).toBeNull()
    expect(screen.getAllByTestId('photo-placeholder').length).toBeGreaterThan(0)
  })

  it('flags the dishes whose allergens are not confirmed', async () => {
    vi.mocked(loadCarta).mockResolvedValue({
      ...carta,
      items: carta.items.map((item) =>
        item.id === 'd1' ? { ...item, allergens_confirmed: false } : item,
      ),
    })
    await renderPage()
    expect(screen.getAllByText('Alérgenos sin confirmar')).toHaveLength(1)
  })

  it('clears the plato del día when none is chosen', async () => {
    await renderPage()
    openToday()
    fireEvent.change(screen.getByLabelText('Plato del día'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Hoy en la barra' }))
    await waitFor(() => expect(saveDailyPicks).toHaveBeenCalledWith('', []))
  })

  it('stops at six specials', async () => {
    const extra = Array.from({ length: 6 }, (_, index) => ({
      id: `e${index}`,
      name: `Plato ${index}`,
      category: 'raciones',
      prices_cents: [500],
      allergens: [],
      allergens_confirmed: true,
      photo: null,
      is_available: true,
      badge: null,
      channel_visibility: ['app'],
    }))
    vi.mocked(loadCarta).mockResolvedValue({ ...carta, items: [...carta.items, ...extra] })
    await renderPage()
    openToday()
    for (let index = 0; index < 6; index += 1)
      fireEvent.click(inTemporada().getByLabelText(`Plato ${index}`))
    fireEvent.click(inTemporada().getByLabelText('Tortilla'))
    expect((inTemporada().getByLabelText('Tortilla') as HTMLInputElement).checked).toBe(false)
  })

  it('shows a fixed message when the picks cannot be saved', async () => {
    vi.mocked(saveDailyPicks).mockRejectedValue(new ApiError('server'))
    await renderPage()
    openToday()
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Hoy en la barra' }))
    expect(await screen.findByText('El servidor no ha podido responder.')).toBeTruthy()
  })

  it('shows the carta failure when it cannot be read', async () => {
    vi.mocked(loadCarta).mockRejectedValue(new ApiError('network'))
    render(<CatalogPage />, { wrapper: MemoryRouter })
    expect(await screen.findByText('No pudimos conectar con el servidor.')).toBeTruthy()
  })

  it('opens the groups of modifiers and the menus in their own tabs', async () => {
    await renderPage()
    fireEvent.click(screen.getByRole('tab', { name: 'Modificadores' }))
    expect(screen.getByText('grupos para Pulpo á feira, Flan, Tortilla')).toBeTruthy()
    expect(screen.queryByLabelText('Buscar plato')).toBeNull()
    const bundles = screen.getByRole('tab', { name: 'Menús y combos' })
    fireEvent.click(bundles)
    expect(bundles.getAttribute('aria-selected')).toBe('true')
    expect(screen.getByText('menús del bar')).toBeTruthy()
    expect(screen.queryByText(/^grupos para/)).toBeNull()
  })

  it('opens the prices by time with the categories of the carta', async () => {
    await renderPage()
    const tab = screen.getByRole('tab', { name: 'Precios por horario' })
    fireEvent.click(tab)
    expect(tab.getAttribute('aria-selected')).toBe('true')
    expect(screen.getByText('reglas para Raciones, Postres')).toBeTruthy()
    expect(screen.queryByLabelText('Buscar plato')).toBeNull()
  })

  it('goes from a dish to the groups of modifiers without saving the dish', async () => {
    await renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Editar Pulpo á feira' }))
    fireEvent.click(
      await screen.findByRole('button', { name: 'Gestionar grupos de modificadores' }),
    )
    expect(screen.getByRole('tab', { name: 'Modificadores' }).getAttribute('aria-selected')).toBe(
      'true',
    )
    expect(saveDish).not.toHaveBeenCalled()
  })

  it('shows a failed availability change as an error', async () => {
    vi.mocked(setAvailability).mockRejectedValue(new ApiError('forbidden'))
    await renderPage()
    fireEvent.click(screen.getByRole('switch', { name: 'Disponible: Pulpo á feira' }))
    expect(await screen.findByText('No tienes permiso para esta acción.')).toBeTruthy()
  })
})
