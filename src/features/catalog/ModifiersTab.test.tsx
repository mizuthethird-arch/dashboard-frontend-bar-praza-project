// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ApiError, type ApiErrorKind } from '../../shared/api/errors'
import { EU_ALLERGENS } from './allergens'
import type { CartaDish } from './carta-api'
import { loadGroups, removeGroup, saveGroup } from './modifiers-api'
import { ModifiersTab } from './ModifiersTab'

vi.mock('./modifiers-api', () => ({
  loadGroups: vi.fn(),
  loadDishGroups: vi.fn(),
  saveDishGroups: vi.fn(),
  saveGroup: vi.fn(),
  removeGroup: vi.fn(),
}))

const dish = (id: string, name: string): CartaDish => ({
  id,
  name,
  category: 'raciones',
  prices_cents: [1100],
  allergens: [],
  allergens_confirmed: true,
  photo: null,
  is_available: true,
  badge: null,
  channel_visibility: ['app'],
})
const dishes = [dish('d1', 'Pulpo á feira'), dish('d2', 'Raxo')]

const SALSA = {
  id: 'g1',
  name: 'Salsa',
  min_choices: 1,
  max_choices: 1,
  modifiers: [
    { id: 'm1', name: 'Dulce', price_delta_cents: 0, allergens: null },
    {
      id: 'm2',
      name: 'Picante',
      price_delta_cents: 50,
      allergens: [
        { code: 'gluten' as const, may_contain: false },
        { code: 'leche' as const, may_contain: true },
      ],
    },
  ],
  products: [
    { id: 'd1', name: 'Pulpo á feira' },
    { id: 'd2', name: 'Raxo' },
  ],
}
const GLUTEN_AND_MILK = SALSA.modifiers[1]?.allergens
const PAN = {
  id: 'g2',
  name: 'Pan',
  min_choices: 0,
  max_choices: 1,
  modifiers: [{ id: 'm3', name: 'Con pan', price_delta_cents: 100, allergens: [] }],
  products: ['Uno', 'Dos', 'Tres', 'Cuatro'].map((name) => ({ id: name, name })),
}

const FAILED = 'No se pudo guardar el grupo. Inténtalo de nuevo.'

const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const valueOf = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value
const groupButton = (name: RegExp) => screen.getByRole('button', { name })

const summaries = () =>
  [...document.querySelectorAll('details > summary')].map((summary) => summary.textContent)
const selectOf = (label: string) => screen.getByLabelText(label) as HTMLSelectElement
const chosen = (label: string) => selectOf(label).selectedOptions[0]?.textContent
const reviewed = (option: number) =>
  screen.getByLabelText(`Alérgenos revisados de la opción ${option}`) as HTMLInputElement

function pick(label: string, text: string) {
  const option = [...selectOf(label).options].find((item) => item.textContent === text)
  fireEvent.change(selectOf(label), { target: { value: option?.value } })
}

async function savedAllergens() {
  press('Guardar grupo')
  await screen.findByText('Grupo guardado.')
  return vi.mocked(saveGroup).mock.calls[0]?.[0].modifiers.map((modifier) => modifier.allergens)
}

async function openGroup() {
  render(<ModifiersTab dishes={dishes} />)
  fireEvent.click(await screen.findByRole('button', { name: /^Salsa/ }))
}

async function openNew() {
  render(<ModifiersTab dishes={dishes} />)
  await screen.findByRole('button', { name: /^Salsa/ })
  press('Nuevo grupo')
}

describe('ModifiersTab', () => {
  beforeEach(() => {
    vi.mocked(loadGroups).mockReset().mockResolvedValue([SALSA, PAN])
    vi.mocked(saveGroup).mockReset().mockResolvedValue(undefined)
    vi.mocked(removeGroup).mockReset().mockResolvedValue(undefined)
  })

  afterEach(cleanup)

  it('lists the groups with their rule, options and dishes', async () => {
    render(<ModifiersTab dishes={dishes} />)
    expect(
      await screen.findByText('Elige 1 · obligatorio · 2 opciones · en Pulpo á feira, Raxo'),
    ).toBeTruthy()
    expect(screen.getByText('0–1 · opcional · 1 opción · en 4 platos')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: 'Modificadores' })).toBeTruthy()
  })

  it('changes how many options can be chosen', async () => {
    await openGroup()
    fill('Mínimo a elegir', '0')
    fill('Máximo a elegir', '2')
    press('Guardar grupo')
    expect(await screen.findByText('Grupo guardado.')).toBeTruthy()
    expect(saveGroup).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'g1', min_choices: 0, max_choices: 2 }),
      'd1',
    )
  })

  it('says when there are no groups yet', async () => {
    vi.mocked(loadGroups).mockResolvedValue([])
    render(<ModifiersTab dishes={dishes} />)
    expect(await screen.findByText('Aún no hay grupos de modificadores.')).toBeTruthy()
  })

  it.each<ApiErrorKind>(['unauthorized', 'forbidden', 'server', 'network', 'contract'])(
    'shows an error when the groups cannot be read: %s',
    async (kind) => {
      vi.mocked(loadGroups).mockRejectedValue(new ApiError(kind))
      render(<ModifiersTab dishes={dishes} />)
      expect(await screen.findByRole('alert')).toBeTruthy()
      expect(screen.queryByText('Aún no hay grupos de modificadores.')).toBeNull()
    },
  )

  it('opens a group in the form and marks it as chosen', async () => {
    await openGroup()
    expect(groupButton(/^Salsa/).getAttribute('aria-pressed')).toBe('true')
    expect(groupButton(/^Pan/).getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByRole('heading', { name: 'Editar grupo' })).toBeTruthy()
    expect(valueOf('Nombre del grupo')).toBe('Salsa')
    expect(valueOf('Mínimo a elegir')).toBe('1')
    expect(valueOf('Máximo a elegir')).toBe('1')
    expect(valueOf('Opción 2')).toBe('Picante')
    expect(valueOf('Suplemento 2')).toBe('0,50')
    expect(screen.queryByLabelText('Plato')).toBeNull()
  })

  it('saves a changed group, says so and reads the list again', async () => {
    await openGroup()
    fill('Nombre del grupo', 'Salsas')
    press('Quitar la opción 1')
    press('Añadir opción')
    fill('Opción 2', 'Brava')
    fill('Suplemento 2', '1,50')
    press('Guardar grupo')
    const done = await screen.findByText('Grupo guardado.')
    expect(done.getAttribute('role')).toBe('status')
    expect(saveGroup).toHaveBeenCalledWith(
      {
        id: 'g1',
        name: 'Salsas',
        min_choices: 1,
        max_choices: 1,
        modifiers: [
          { name: 'Picante', price_delta_cents: 50, allergens: GLUTEN_AND_MILK },
          { name: 'Brava', price_delta_cents: 150, allergens: null },
        ],
      },
      'd1',
    )
    await waitFor(() => expect(loadGroups).toHaveBeenCalledTimes(2))
  })

  it('creates a group on the chosen dish', async () => {
    await openNew()
    expect(screen.getByRole('heading', { name: 'Nuevo grupo' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Borrar grupo' })).toBeNull()
    fill('Nombre del grupo', 'Punto')
    fill('Plato', 'd2')
    fill('Opción 1', 'Poco hecho')
    press('Guardar grupo')
    await waitFor(() =>
      expect(saveGroup).toHaveBeenCalledWith(
        {
          name: 'Punto',
          min_choices: 1,
          max_choices: 1,
          modifiers: [{ name: 'Poco hecho', price_delta_cents: 0, allergens: null }],
        },
        'd2',
      ),
    )
  })

  it('does not send a group with a problem', async () => {
    await openNew()
    press('Guardar grupo')
    expect((await screen.findByRole('alert')).textContent).toBe('Escribe el nombre del grupo.')
    fill('Nombre del grupo', 'Punto')
    press('Guardar grupo')
    expect(screen.getByRole('alert').textContent).toBe('Elige el plato que lleva el grupo.')
    expect(saveGroup).not.toHaveBeenCalled()
  })

  it.each<ApiErrorKind>(['forbidden', 'invalid', 'server', 'network'])(
    'keeps what was typed when the save fails: %s',
    async (kind) => {
      vi.mocked(saveGroup).mockRejectedValue(new ApiError(kind))
      await openGroup()
      fill('Nombre del grupo', 'Salsas')
      press('Guardar grupo')
      expect((await screen.findByRole('alert')).textContent).toBe(FAILED)
      expect(valueOf('Nombre del grupo')).toBe('Salsas')
      expect(screen.queryByText('Grupo guardado.')).toBeNull()
    },
  )

  it('saves once when the button is pressed twice', async () => {
    vi.mocked(saveGroup).mockReturnValue(new Promise(() => {}))
    await openGroup()
    press('Guardar grupo')
    press('Guardar grupo')
    expect(saveGroup).toHaveBeenCalledTimes(1)
  })

  it('stops at 20 options', async () => {
    await openNew()
    for (let count = 1; count < 20; count += 1) press('Añadir opción')
    expect(screen.getByLabelText('Opción 20')).toBeTruthy()
    const add = screen.getByRole('button', { name: 'Añadir opción' }) as HTMLButtonElement
    expect(add.disabled).toBe(true)
  })

  it('moves an option with Alt and the arrows, never past the ends or without Alt', async () => {
    await openGroup()
    const handle = (n: number) =>
      screen.getByRole('button', { name: `Arrastrar para reordenar la opción ${n}` })
    fireEvent.keyDown(handle(2), { key: 'ArrowUp' })
    fireEvent.keyDown(handle(1), { key: 'ArrowUp', altKey: true })
    fireEvent.keyDown(handle(2), { key: 'ArrowDown', altKey: true })
    expect(valueOf('Opción 1')).toBe('Dulce')
    fireEvent.keyDown(handle(2), { key: 'ArrowUp', altKey: true })
    expect(valueOf('Opción 1')).toBe('Picante')
    expect(valueOf('Suplemento 1')).toBe('0,50')
    fireEvent.keyDown(handle(1), { key: 'ArrowDown', altKey: true })
    expect(valueOf('Opción 1')).toBe('Dulce')
  })

  it('moves an option by dragging it onto another', async () => {
    await openGroup()
    const handle = (n: number) =>
      screen.getByRole('button', { name: `Arrastrar para reordenar la opción ${n}` })
    fireEvent.drop(handle(1))
    expect(valueOf('Opción 1')).toBe('Dulce')
    fireEvent.dragStart(handle(2))
    fireEvent.dragOver(handle(1))
    fireEvent.drop(handle(1))
    expect(valueOf('Opción 1')).toBe('Picante')
  })

  it('deletes a group only after a second yes', async () => {
    await openGroup()
    press('Borrar grupo')
    expect(screen.getByText('Se quitará de 2 platos.')).toBeTruthy()
    press('Cancelar')
    expect(screen.queryByText('Se quitará de 2 platos.')).toBeNull()
    expect(removeGroup).not.toHaveBeenCalled()
    press('Borrar grupo')
    vi.mocked(loadGroups).mockResolvedValue([PAN])
    press('Sí, borrar')
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Salsa/ })).toBeNull())
    expect(removeGroup).toHaveBeenCalledWith(SALSA)
    expect(removeGroup).toHaveBeenCalledTimes(1)
  })

  it('writes one dish in the singular', async () => {
    vi.mocked(loadGroups).mockResolvedValue([{ ...SALSA, products: SALSA.products.slice(0, 1) }])
    await openGroup()
    press('Borrar grupo')
    expect(screen.getByText('Se quitará de 1 plato.')).toBeTruthy()
  })

  it('keeps the group and shows an error when it cannot be deleted', async () => {
    vi.mocked(removeGroup).mockRejectedValue(new ApiError('server'))
    await openGroup()
    press('Borrar grupo')
    press('Sí, borrar')
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(groupButton(/^Salsa/)).toBeTruthy()
  })

  it('says the allergens of each option: not given, none, or their names', async () => {
    await openGroup()
    expect(summaries()).toEqual(['Alérgenos: sin indicar', 'Alérgenos: Gluten, Leche (trazas)'])
    fireEvent.click(groupButton(/^Pan/))
    expect(summaries()).toEqual(['Alérgenos: ninguno'])
  })

  it('has the 14 allergens in each option with what was saved', async () => {
    await openGroup()
    for (const { label } of EU_ALLERGENS) {
      const texts = [...selectOf(`${label} en la opción 1`).options].map((item) => item.textContent)
      expect(texts).toEqual(['No', 'Contiene', 'Trazas'])
      expect(chosen(`${label} en la opción 1`)).toBe('No')
    }
    expect(screen.getAllByLabelText(/ en la opción 2$/)).toHaveLength(14)
    expect(chosen('Gluten en la opción 2')).toBe('Contiene')
    expect(chosen('Leche en la opción 2')).toBe('Trazas')
    expect(chosen('Huevo en la opción 2')).toBe('No')
    expect([reviewed(1).checked, reviewed(2).checked]).toEqual([false, true])
  })

  it('ticks "revisados" when an allergen is chosen, and saves it', async () => {
    await openGroup()
    pick('Huevo en la opción 1', 'Contiene')
    expect(reviewed(1).checked).toBe(true)
    expect(summaries()[0]).toBe('Alérgenos: Huevo')
    pick('Soja en la opción 1', 'Trazas')
    expect(await savedAllergens()).toEqual([
      [
        { code: 'huevo', may_contain: false },
        { code: 'soja', may_contain: true },
      ],
      GLUTEN_AND_MILK,
    ])
  })

  it('changes an allergen to traces and takes another one off', async () => {
    await openGroup()
    pick('Gluten en la opción 2', 'Trazas')
    pick('Leche en la opción 2', 'No')
    expect(summaries()[1]).toBe('Alérgenos: Gluten (trazas)')
    expect(await savedAllergens()).toEqual([null, [{ code: 'gluten', may_contain: true }]])
  })

  it('stays reviewed, with none, when the last allergen is taken off', async () => {
    await openGroup()
    pick('Gluten en la opción 2', 'No')
    pick('Leche en la opción 2', 'No')
    expect(reviewed(2).checked).toBe(true)
    expect(summaries()[1]).toBe('Alérgenos: ninguno')
    expect(await savedAllergens()).toEqual([null, []])
  })

  it('confirms that an option has none, and forgets the allergens of one not reviewed', async () => {
    await openGroup()
    fireEvent.click(reviewed(1))
    fireEvent.click(reviewed(2))
    expect(summaries()).toEqual(['Alérgenos: ninguno', 'Alérgenos: sin indicar'])
    expect(chosen('Gluten en la opción 2')).toBe('No')
    expect(await savedAllergens()).toEqual([[], null])
  })

  it('keeps the allergens with their option when it moves', async () => {
    await openGroup()
    const handle = screen.getByRole('button', { name: 'Arrastrar para reordenar la opción 2' })
    fireEvent.keyDown(handle, { key: 'ArrowUp', altKey: true })
    expect(valueOf('Opción 1')).toBe('Picante')
    expect(summaries()).toEqual(['Alérgenos: Gluten, Leche (trazas)', 'Alérgenos: sin indicar'])
    expect(await savedAllergens()).toEqual([GLUTEN_AND_MILK, null])
  })

  it('starts a new option without allergen information', async () => {
    await openGroup()
    press('Añadir opción')
    expect(summaries()[2]).toBe('Alérgenos: sin indicar')
    expect(reviewed(3).checked).toBe(false)
  })

  it('shows a name with HTML as text', async () => {
    const name = '<img src=x onerror=alert(1)>'
    vi.mocked(loadGroups).mockResolvedValue([{ ...SALSA, name }])
    const { container } = render(<ModifiersTab dishes={dishes} />)
    expect(await screen.findByText(name)).toBeTruthy()
    expect(container.querySelector('img')).toBeNull()
  })
})
