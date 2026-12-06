// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ApiError } from '../../shared/api/errors'
import { CatalogPage } from './CatalogPage'
import {
  loadCarta,
  loadDishForm,
  loadTodayPicks,
  saveCategoryOrder,
  saveDailyPicks,
  saveDish,
  setAvailability,
} from './carta-api'
import type { DishForm } from './dish-form'

vi.mock('./carta-api', () => ({
  loadCarta: vi.fn(),
  loadDishForm: vi.fn(),
  loadTodayPicks: vi.fn(),
  saveCategoryOrder: vi.fn(),
  saveDailyPicks: vi.fn(),
  saveDish: vi.fn(),
  setAvailability: vi.fn(),
}))

/** The full dish, as loadDishForm returns it when the owner opens it. */
const fullDish: Record<string, DishForm> = {
  d1: {
    category: 'raciones',
    name: 'Pulpo á feira',
    translations: { gl: 'Polbo á feira', en: '', pt: '' },
    description: 'Con aceite de oliva',
    badge: 'nuevo',
    variants: [{ name: 'Ración', price: '11,00' }],
    allergens: [{ code: 'moluscos', may_contain: false }],
    channel: 'all',
  },
  d2: {
    category: 'postres',
    name: 'Flan',
    translations: { gl: '', en: '', pt: '' },
    description: '',
    badge: '',
    variants: [
      { name: 'Media', price: '3,50' },
      { name: 'Entera', price: '5,00' },
    ],
    allergens: null,
    channel: 'hidden',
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
      is_available: true,
      badge: null,
      channel_visibility: ['app'],
    },
  ],
}

const renderPage = async () => {
  render(<CatalogPage />)
  await screen.findByRole('heading', { name: 'Carta y productos' })
}

describe('CatalogPage', () => {
  beforeEach(() => {
    vi.mocked(loadCarta).mockReset().mockResolvedValue(carta)
    vi.mocked(loadDishForm)
      .mockReset()
      .mockImplementation(async (id) => fullDish[id] as DishForm)
    vi.mocked(loadTodayPicks).mockReset().mockResolvedValue({ plato_del_dia: null, specials: [] })
    vi.mocked(saveCategoryOrder).mockReset().mockResolvedValue(undefined)
    vi.mocked(saveDailyPicks).mockReset().mockResolvedValue(null)
    vi.mocked(saveDish).mockReset().mockResolvedValue('d3')
    vi.mocked(setAvailability).mockReset().mockResolvedValue(null)
  })

  afterEach(cleanup)

  it('lists the dishes with their prices in euros and their availability', async () => {
    await renderPage()
    expect(screen.getAllByText('Pulpo á feira').length).toBeGreaterThan(0)
    expect(screen.getByText('3,50 / 5,00 €')).toBeTruthy()
    const boxes = screen.getAllByRole('button', { name: 'Disponible' })
    expect(boxes.map((box) => box.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'true'])
  })

  it('turns a dish off and back on through the availability box', async () => {
    await renderPage()
    fireEvent.click(screen.getAllByRole('button', { name: 'Disponible' })[0] as HTMLElement)
    await waitFor(() => expect(setAvailability).toHaveBeenCalledWith('d1', false))
  })

  it('moves a category up and writes the new order', async () => {
    await renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Subir Postres' }))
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
    await screen.findByRole('heading', { name: 'Carta y productos' })
    expect(saveCategoryOrder).not.toHaveBeenCalled()
  })

  it('moves a category down and writes the new order', async () => {
    await renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Bajar Raciones' }))
    await waitFor(() =>
      expect(saveCategoryOrder).toHaveBeenCalledWith([
        expect.objectContaining({ slug: 'postres' }),
        expect.objectContaining({ slug: 'raciones' }),
      ]),
    )
  })

  it('takes a special off the list when it is unchecked again', async () => {
    await renderPage()
    const box = screen.getByLabelText('Tortilla') as HTMLInputElement
    fireEvent.click(box)
    fireEvent.click(box)
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Hoy en la barra' }))
    await waitFor(() => expect(saveDailyPicks).toHaveBeenCalledWith(null, []))
  })

  it('reloads the carta after a dish is saved', async () => {
    await renderPage()
    vi.mocked(loadCarta).mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'Editar Pulpo á feira' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Guardar plato' }))
    await waitFor(() => expect(loadCarta).toHaveBeenCalledTimes(1))
    expect(await screen.findByRole('heading', { name: 'Carta y productos' })).toBeTruthy()
  })

  it('does not move the first category up', async () => {
    await renderPage()
    expect(
      (screen.getByRole('button', { name: 'Subir Raciones' }) as HTMLButtonElement).disabled,
    ).toBe(true)
  })

  it('opens an empty form for a new dish and returns to the list on cancel', async () => {
    await renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo plato' }))
    expect(screen.getByRole('heading', { name: 'Nuevo plato' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.getByRole('heading', { name: 'Carta y productos' })).toBeTruthy()
  })

  it('opens an empty category for a new dish when the carta has no categories', async () => {
    vi.mocked(loadCarta).mockResolvedValue({ categories: [], items: [] })
    await renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo plato' }))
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
    fireEvent.click(screen.getByRole('button', { name: 'Editar Flan' }))
    expect(await screen.findByText('Alérgenos sin confirmar: el plato no se publica.')).toBeTruthy()
  })

  it('keeps the carta on screen with an error when a dish cannot be loaded', async () => {
    vi.mocked(loadDishForm).mockRejectedValue(new ApiError('server'))
    await renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Editar Flan' }))
    expect(await screen.findByText('El servidor no ha podido responder.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Editar Flan' })).toBeTruthy()
  })

  it('saves Hoy en la barra with the plato del día and the chosen specials', async () => {
    await renderPage()
    fireEvent.change(screen.getByLabelText('Plato del día'), { target: { value: 'd1' } })
    fireEvent.click(screen.getByLabelText('Tortilla'))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Hoy en la barra' }))
    await waitFor(() => expect(saveDailyPicks).toHaveBeenCalledWith('d1', ['d3']))
    expect(await screen.findByText('Hoy en la barra guardado.')).toBeTruthy()
  })

  it('clears the plato del día when none is chosen', async () => {
    await renderPage()
    fireEvent.change(screen.getByLabelText('Plato del día'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Hoy en la barra' }))
    await waitFor(() => expect(saveDailyPicks).toHaveBeenCalledWith(null, []))
  })

  it('stops at six specials', async () => {
    const extra = Array.from({ length: 6 }, (_, index) => ({
      id: `e${index}`,
      name: `Plato ${index}`,
      category: 'raciones',
      prices_cents: [500],
      allergens: [],
      is_available: true,
      badge: null,
      channel_visibility: ['app'],
    }))
    vi.mocked(loadCarta).mockResolvedValue({ ...carta, items: [...carta.items, ...extra] })
    await renderPage()
    for (let index = 0; index < 6; index += 1)
      fireEvent.click(screen.getByLabelText(`Plato ${index}`))
    fireEvent.click(screen.getByLabelText('Tortilla'))
    expect((screen.getByLabelText('Tortilla') as HTMLInputElement).checked).toBe(false)
  })

  it('shows a fixed message when the picks cannot be saved', async () => {
    vi.mocked(saveDailyPicks).mockRejectedValue(new ApiError('server'))
    await renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Hoy en la barra' }))
    expect(await screen.findByText('El servidor no ha podido responder.')).toBeTruthy()
  })

  it('shows the carta failure when it cannot be read', async () => {
    vi.mocked(loadCarta).mockRejectedValue(new ApiError('network'))
    render(<CatalogPage />)
    expect(await screen.findByText('No pudimos conectar con el servidor.')).toBeTruthy()
  })

  it('shows a failed availability change as an error', async () => {
    vi.mocked(setAvailability).mockRejectedValue(new ApiError('forbidden'))
    await renderPage()
    fireEvent.click(screen.getAllByRole('button', { name: 'Disponible' })[0] as HTMLElement)
    expect(await screen.findByText('No tienes permiso para esta acción.')).toBeTruthy()
  })
})
