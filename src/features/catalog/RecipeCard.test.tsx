// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { ApiError } from '../../shared/api/errors'
import { loadStock } from '../dashboard/stock/stock-api'
import { loadRecipe, saveRecipe } from './recipe-api'
import { RecipeCard } from './RecipeCard'

vi.mock('./recipe-api', () => ({ loadRecipe: vi.fn(), saveRecipe: vi.fn() }))
vi.mock('../dashboard/stock/stock-api', () => ({ loadStock: vi.fn() }))

const item = (id: string, name: string, unit: 'g' | 'ml' | 'unit', extra = {}) => ({
  id,
  name,
  unit,
  on_hand_milli: 0,
  min_level_milli: 0,
  below_min: false,
  tracking: true,
  supplier_id: null,
  barcode: null,
  used_in: [],
  portions: [],
  archived_at: null,
  updated_at: '2026-12-01T00:00:00.000Z',
  ...extra,
})
const PULPO = item('i1', 'Pulpo cocido', 'g')
const PATATA = item('i2', 'Patata gallega', 'g')
const ACEITE = item('i3', 'Aceite', 'ml')
const VIEJO = item('i4', 'Viejo', 'g', { archived_at: '2026-01-01T00:00:00.000Z' })
const variants = [
  { id: 'v1', name: 'Ración' },
  { id: 'v2', name: 'Media ración' },
]
const line = {
  variant_id: 'v1',
  stock_item_id: 'i1',
  name: 'Pulpo cocido',
  unit: 'g' as const,
  quantity_milli: 250_000,
}

function show(props: Partial<Parameters<typeof RecipeCard>[0]> = {}) {
  return render(
    <RecipeCard productId="dish-1" productName="Pulpo á feira" variants={variants} {...props} />,
  )
}

const rows = () => screen.queryAllByRole('row').slice(1)

describe('RecipeCard', () => {
  beforeEach(() => {
    vi.mocked(loadRecipe).mockReset().mockResolvedValue([line])
    vi.mocked(saveRecipe).mockReset().mockResolvedValue([line])
    vi.mocked(loadStock).mockReset().mockResolvedValue([PULPO, PATATA, ACEITE, VIEJO])
  })

  afterEach(cleanup)

  it('shows the saved lines with price, item, amount and unit', async () => {
    show()
    expect(screen.getByText('Cargando la receta…')).toBeTruthy()
    expect(await screen.findByRole('heading', { name: 'Receta · descuento de stock' })).toBeTruthy()
    expect(screen.getByText('Cada venta descuenta estas cantidades del stock.')).toBeTruthy()
    const [first] = rows()
    expect(
      (within(first as HTMLElement).getByLabelText('Precio de la fila 1') as HTMLSelectElement)
        .value,
    ).toBe('v1')
    expect((screen.getByLabelText('Artículo de la fila 1') as HTMLSelectElement).value).toBe('i1')
    expect((screen.getByLabelText('Cantidad de la fila 1') as HTMLInputElement).value).toBe('250')
    expect(within(first as HTMLElement).getByText('g')).toBeTruthy()
    expect(loadRecipe).toHaveBeenCalledWith('dish-1')
  })

  it('offers only items that are not archived', async () => {
    show()
    const select = await screen.findByLabelText('Artículo de la fila 1')
    const names = within(select)
      .getAllByRole('option')
      .map((o) => o.textContent)
    expect(names).toEqual(['Elige un artículo', 'Aceite', 'Patata gallega', 'Pulpo cocido'])
  })

  it('shows nothing when the person cannot manage stock', async () => {
    vi.mocked(loadRecipe).mockResolvedValue(null)
    const { container } = show()
    await waitFor(() => expect(container.textContent).toBe(''))
  })

  it('says so when the recipe cannot be loaded', async () => {
    vi.mocked(loadRecipe).mockRejectedValue(new ApiError('server'))
    show()
    expect((await screen.findByRole('alert')).textContent).toBe('No se pudo cargar la receta.')
  })

  it('says a dish without a recipe takes nothing from the stock', async () => {
    vi.mocked(loadRecipe).mockResolvedValue([])
    show()
    expect(await screen.findByText('Este plato aún no descuenta stock.')).toBeTruthy()
  })

  it('adds an ingredient to the first price, shows its unit and saves the recipe', async () => {
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Añadir ingrediente' }))
    fireEvent.change(screen.getByLabelText('Precio de la fila 2'), { target: { value: 'v2' } })
    fireEvent.change(screen.getByLabelText('Artículo de la fila 2'), { target: { value: 'i3' } })
    fireEvent.change(screen.getByLabelText('Cantidad de la fila 2'), { target: { value: '10,5' } })
    expect(within(rows()[1] as HTMLElement).getByText('ml')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Guardar receta' }))
    expect(await screen.findByText('Receta guardada.')).toBeTruthy()
    expect(saveRecipe).toHaveBeenCalledWith('dish-1', 'Pulpo á feira', [
      { variant_id: 'v1', stock_item_id: 'i1', quantity_milli: 250_000 },
      { variant_id: 'v2', stock_item_id: 'i3', quantity_milli: 10_500 },
    ])
  })

  it('removes a line and saves an empty recipe', async () => {
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Quitar la fila 1' }))
    expect(rows()).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'Guardar receta' }))
    await waitFor(() => expect(saveRecipe).toHaveBeenCalledWith('dish-1', 'Pulpo á feira', []))
  })

  it('does not send a row with a bad amount', async () => {
    show()
    fireEvent.change(await screen.findByLabelText('Cantidad de la fila 1'), {
      target: { value: '0' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar receta' }))
    expect((await screen.findByRole('alert')).textContent).toBe(
      'La cantidad es un número mayor que 0, como 250 o 0,5.',
    )
    expect(saveRecipe).not.toHaveBeenCalled()
  })

  it('tells the person when an item was archived meanwhile', async () => {
    vi.mocked(saveRecipe).mockResolvedValue('unknown_item')
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Guardar receta' }))
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Un artículo ya no está en el stock. Elige otro y guarda de nuevo.',
    )
  })

  it('tells the person when the save fails', async () => {
    vi.mocked(saveRecipe).mockRejectedValue(new ApiError('network'))
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Guardar receta' }))
    expect((await screen.findByRole('alert')).textContent).toBe(
      'No se pudo guardar la receta. Inténtalo de nuevo.',
    )
  })

  it('asks for the prices to be saved first when none has an id', async () => {
    show({ variants: [{ id: undefined, name: 'Nueva' }] })
    expect(
      await screen.findByText('Guarda el plato con sus precios para poder añadir la receta.'),
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Añadir ingrediente' })).toBeNull()
  })
})
