// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ApiError, type ApiErrorKind } from '../../shared/api/errors'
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
    { id: 'm1', name: 'Dulce', price_delta_cents: 0 },
    { id: 'm2', name: 'Picante', price_delta_cents: 50 },
  ],
  products: [
    { id: 'd1', name: 'Pulpo á feira' },
    { id: 'd2', name: 'Raxo' },
  ],
}
const PAN = {
  id: 'g2',
  name: 'Pan',
  min_choices: 0,
  max_choices: 1,
  modifiers: [{ id: 'm3', name: 'Con pan', price_delta_cents: 100 }],
  products: ['Uno', 'Dos', 'Tres', 'Cuatro'].map((name) => ({ id: name, name })),
}

const FAILED = 'No se pudo guardar el grupo. Inténtalo de nuevo.'

const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const valueOf = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value
const groupButton = (name: RegExp) => screen.getByRole('button', { name })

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
          { name: 'Picante', price_delta_cents: 50 },
          { name: 'Brava', price_delta_cents: 150 },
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
          modifiers: [{ name: 'Poco hecho', price_delta_cents: 0 }],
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

  it('shows a name with HTML as text', async () => {
    const name = '<img src=x onerror=alert(1)>'
    vi.mocked(loadGroups).mockResolvedValue([{ ...SALSA, name }])
    const { container } = render(<ModifiersTab dishes={dishes} />)
    expect(await screen.findByText(name)).toBeTruthy()
    expect(container.querySelector('img')).toBeNull()
  })
})
