// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ApiError } from '../../shared/api/errors'
import { saveDish } from './carta-api'
import { ProductForm } from './ProductForm'
import { UNCONFIRMED_ALLERGENS_MESSAGE, emptyDish, type DishForm } from './dish-form'

vi.mock('./carta-api', () => ({ saveDish: vi.fn() }))
vi.mock('./RecipeCard', () => ({
  RecipeCard: (props: { productId: string; productName: string; variants: unknown[] }) => (
    <p>{`receta ${props.productId} ${props.productName} ${JSON.stringify(props.variants)}`}</p>
  ),
}))
vi.mock('./AssistantLink', () => ({
  AssistantLink: (props: { productId: string }) => <p>{`asistente ${props.productId}`}</p>,
}))
vi.mock('./DishModifiersCard', () => ({
  DishModifiersCard: (props: { productId: string; onManage?: () => void }) => (
    <button type="button" onClick={props.onManage}>{`modificadores ${props.productId}`}</button>
  ),
}))

const categories = [{ id: 'c1', slug: 'raciones', name: 'Raciones', sort: 0, count: 0 }]

function renderForm(initial: Partial<DishForm> = {}, dishId: string | null = null) {
  const onSaved = vi.fn()
  const onCancel = vi.fn()
  const onManageModifiers = vi.fn()
  render(
    <ProductForm
      initial={{ ...emptyDish('raciones'), variants: [{ name: 'Única', price: '12' }], ...initial }}
      dishId={dishId}
      categories={categories}
      onSaved={onSaved}
      onCancel={onCancel}
      onManageModifiers={onManageModifiers}
    />,
  )
  return { onSaved, onCancel, onManageModifiers }
}

const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))

describe('ProductForm', () => {
  beforeEach(() => {
    vi.mocked(saveDish).mockReset()
    vi.mocked(saveDish).mockResolvedValue('dish-1')
  })

  afterEach(cleanup)

  it('shows the 14 EU allergens as checkboxes', () => {
    renderForm()
    const boxes = screen.getAllByRole('checkbox')
    expect(boxes).toHaveLength(14)
    for (const label of [
      'Gluten',
      'Crustáceos',
      'Huevo',
      'Pescado',
      'Cacahuetes',
      'Soja',
      'Leche',
      'Frutos de cáscara',
      'Apio',
      'Mostaza',
      'Sésamo',
      'Sulfitos',
      'Altramuces',
      'Moluscos',
    ]) {
      expect(screen.getByLabelText(label)).toBeInstanceOf(HTMLInputElement)
    }
  })

  it('needs the Spanish name, and saves nothing without it', () => {
    renderForm({ category: 'raciones' })
    fill('Importe del precio 1', '12,50')
    submit()
    expect(screen.getByText('Escribe el nombre en español.')).toBeTruthy()
    expect(saveDish).not.toHaveBeenCalled()
  })

  it('reads the price in euros and refuses a price that is not a number of euros', () => {
    renderForm({ category: 'raciones', name: 'Pulpo' })
    fill('Importe del precio 1', 'doce')
    submit()
    expect(screen.getByText(/Cada precio necesita un nombre/)).toBeTruthy()
    expect(saveDish).not.toHaveBeenCalled()
  })

  it('sends the price as the typed euros, which the API turns into whole cents', async () => {
    renderForm({ category: 'raciones', name: 'Pulpo', allergens: [] })
    fill('Importe del precio 1', '12,50')
    submit()
    await waitFor(() => expect(saveDish).toHaveBeenCalledTimes(1))
    expect(vi.mocked(saveDish).mock.calls[0]?.[0].variants).toEqual([
      { name: 'Única', price: '12,50' },
    ])
  })

  it('sends the VAT rate chosen for a price, and 10% is the one shown first', async () => {
    renderForm({ category: 'raciones', name: 'Vino', allergens: [] })
    const rate = screen.getByLabelText('IVA del precio 1') as HTMLSelectElement
    expect(rate.value).toBe('1000')
    fireEvent.change(rate, { target: { value: '2100' } })
    submit()
    await waitFor(() => expect(saveDish).toHaveBeenCalledTimes(1))
    expect(vi.mocked(saveDish).mock.calls[0]?.[0].variants).toEqual([
      { name: 'Única', price: '12', vatRateBp: 2100 },
    ])
  })

  it('blocks publishing while the allergens are unknown, and says why', () => {
    renderForm({ category: 'raciones', name: 'Pulpo', channel: 'all', allergens: null })
    submit()
    expect(screen.getByText(UNCONFIRMED_ALLERGENS_MESSAGE)).toBeTruthy()
    expect(saveDish).not.toHaveBeenCalled()
  })

  it('keeps a hidden dish savable while its allergens are unknown', async () => {
    renderForm({ category: 'raciones', name: 'Pulpo', channel: 'hidden', allergens: null })
    submit()
    await waitFor(() => expect(saveDish).toHaveBeenCalledTimes(1))
  })

  it('publishes after the owner confirms the allergens, even with none', async () => {
    renderForm({ category: 'raciones', name: 'Pulpo', channel: 'all', allergens: null })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar alérgenos' }))
    expect(screen.getByText('Alérgenos confirmados.')).toBeTruthy()
    submit()
    await waitFor(() => expect(saveDish).toHaveBeenCalledTimes(1))
  })

  it('adds and removes an allergen from the list', () => {
    renderForm({ category: 'raciones', name: 'Pulpo', allergens: [] })
    fireEvent.click(screen.getByLabelText('Moluscos'))
    expect(vi.mocked(saveDish)).not.toHaveBeenCalled()
    expect((screen.getByLabelText('Moluscos') as HTMLInputElement).checked).toBe(true)
    fireEvent.click(screen.getByLabelText('Moluscos'))
    expect((screen.getByLabelText('Moluscos') as HTMLInputElement).checked).toBe(false)
  })

  it('refuses a photo that is not an image of the allowed types, or is over 8 MB', () => {
    renderForm()
    const input = screen.getByLabelText('Foto del plato') as HTMLInputElement
    fireEvent.change(input, {
      target: { files: [new File(['x'], 'plato.gif', { type: 'image/gif' })] },
    })
    expect(
      screen.getByText('La foto tiene que ser JPEG, PNG o WebP de 8 MB como máximo.'),
    ).toBeTruthy()
  })

  it('calls onSaved after a successful save', async () => {
    const { onSaved } = renderForm({ category: 'raciones', name: 'Pulpo', allergens: [] })
    submit()
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
  })

  it('shows a fixed message when the save fails, and keeps the form open', async () => {
    vi.mocked(saveDish).mockRejectedValue(new ApiError('server'))
    const { onSaved } = renderForm({ category: 'raciones', name: 'Pulpo', allergens: [] })
    submit()
    expect(
      await screen.findByText(
        'No se pudo guardar todo el plato. Revisa los datos y guárdalo de nuevo.',
      ),
    ).toBeTruthy()
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('shows the network message when the connection drops', async () => {
    vi.mocked(saveDish).mockRejectedValue(new ApiError('network'))
    renderForm({ category: 'raciones', name: 'Pulpo', allergens: [] })
    submit()
    expect(await screen.findByText('No pudimos conectar con el servidor.')).toBeTruthy()
  })

  it('adds a price row, edits it and removes it again', () => {
    renderForm({ category: 'raciones', name: 'Pulpo' })
    fireEvent.click(screen.getByRole('button', { name: 'Añadir precio' }))
    fill('Nombre del precio 2', 'Entera')
    fill('Importe del precio 2', '19')
    fireEvent.click(screen.getAllByRole('button', { name: 'Quitar precio' }).at(-1) as HTMLElement)
    expect(screen.queryByLabelText('Nombre del precio 2')).toBeNull()
  })

  it('keeps the description, badge and translations that are typed', async () => {
    renderForm({ category: 'raciones', name: 'Pulpo', allergens: [] })
    fill('Descripción', 'Con pimentón')
    fill('Etiqueta', 'nuevo')
    fill('Nombre en gallego', 'Polbo')
    submit()
    await waitFor(() => expect(saveDish).toHaveBeenCalledTimes(1))
    expect(vi.mocked(saveDish).mock.calls[0]?.[0]).toMatchObject({
      description: 'Con pimentón',
      badge: 'nuevo',
      translations: {
        gl: { name: 'Polbo', description: '' },
        en: { name: '', description: '' },
        pt: { name: '', description: '' },
      },
    })
  })

  it('takes a photo that is a JPEG under 8 MB, and drops it when the choice is cleared', () => {
    renderForm()
    const input = screen.getByLabelText('Foto del plato') as HTMLInputElement
    fireEvent.change(input, {
      target: { files: [new File(['x'], 'plato.jpg', { type: 'image/jpeg' })] },
    })
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.change(input, { target: { files: [] } })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('lets a dish go to the bar without its allergens, because the bar is not public', async () => {
    renderForm({ category: 'raciones', name: 'Pulpo', allergens: null, channel: 'hidden' })
    fireEvent.change(screen.getByLabelText('Dónde se ve'), { target: { value: 'bar' } })
    submit()
    await waitFor(() => expect(saveDish).toHaveBeenCalledTimes(1))
  })

  it('takes the Spanish name and the category as they are typed or chosen', async () => {
    renderForm({ allergens: [], variants: [{ name: 'Única', price: '12' }] })
    fill('Nombre en español', 'Pulpo á feira')
    fill('Categoría', 'raciones')
    submit()
    await waitFor(() => expect(saveDish).toHaveBeenCalledTimes(1))
    expect(vi.mocked(saveDish).mock.calls[0]?.[0]).toMatchObject({
      name: 'Pulpo á feira',
      category: 'raciones',
    })
  })

  it('confirms the allergens when the first one is ticked on a dish whose allergens were unknown', () => {
    renderForm({ category: 'raciones', name: 'Pulpo', allergens: null })
    fireEvent.click(screen.getByLabelText('Moluscos'))
    expect(screen.getByText('Alérgenos confirmados.')).toBeTruthy()
  })

  it('asks for a category before saving', () => {
    renderForm({ category: '', name: 'Pulpo', allergens: [] })
    submit()
    expect(screen.getByText('Elige una categoría.')).toBeTruthy()
    expect(saveDish).not.toHaveBeenCalled()
  })

  it('cancels without saving', () => {
    const { onCancel } = renderForm()
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('shows the recipe of a saved dish with the ids of its prices', () => {
    renderForm({ name: 'Pulpo', variants: [{ id: 'v1', name: 'Ración', price: '19' }] }, 'dish-1')
    expect(screen.getByText('receta dish-1 Pulpo [{"id":"v1","name":"Ración"}]')).toBeTruthy()
  })

  it('shows the modifiers of a saved dish and goes to the groups of the bar', () => {
    const { onManageModifiers } = renderForm({ name: 'Pulpo' }, 'dish-1')
    fireEvent.click(screen.getByRole('button', { name: 'modificadores dish-1' }))
    expect(onManageModifiers).toHaveBeenCalledTimes(1)
    expect(saveDish).not.toHaveBeenCalled()
  })

  it('has no modifiers for a new dish', () => {
    renderForm()
    expect(screen.queryByText(/^modificadores/)).toBeNull()
  })

  it('has no recipe for a new dish', () => {
    renderForm()
    expect(screen.queryByText(/^receta/)).toBeNull()
  })
})
