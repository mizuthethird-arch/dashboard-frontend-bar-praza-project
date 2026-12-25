// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ApiError, type ApiErrorKind } from '../../shared/api/errors'
import { DishModifiersCard } from './DishModifiersCard'
import type { ModifierGroup } from './modifier-groups'
import { loadDishGroups, loadGroups, saveDishGroups } from './modifiers-api'

vi.mock('./modifiers-api', () => ({
  loadGroups: vi.fn(),
  loadDishGroups: vi.fn(),
  saveDishGroups: vi.fn(),
}))

const SALSA = {
  id: 'g1',
  name: 'Salsa',
  min_choices: 1,
  max_choices: 1,
  modifiers: [
    { id: 'm1', name: 'Dulce', price_delta_cents: 0, allergens: null },
    { id: 'm2', name: 'Picante', price_delta_cents: 0, allergens: [] },
  ],
}
const QUESO = {
  id: 'g2',
  name: 'Extra de queso',
  min_choices: 0,
  max_choices: 1,
  modifiers: [
    {
      id: 'm3',
      name: 'Queso',
      price_delta_cents: 150,
      allergens: [{ code: 'leche' as const, may_contain: false }],
    },
  ],
}
const PAN = {
  id: 'g3',
  name: 'Pan',
  min_choices: 0,
  max_choices: 1,
  modifiers: [{ id: 'm4', name: 'Con pan', price_delta_cents: 100, allergens: null }],
}
/** The group as it is saved: its options go without their ids. */
const input = (group: ModifierGroup) => ({
  ...group,
  modifiers: group.modifiers.map(({ name, price_delta_cents, allergens }) => ({
    name,
    price_delta_cents,
    allergens,
  })),
})
const shared = (group: ModifierGroup) => ({ ...group, products: [{ id: 'd2', name: 'Raxo' }] })

const onManage = vi.fn()
const show = () => render(<DishModifiersCard productId="d1" onManage={onManage} />)
const box = (name: RegExp) => screen.getByRole('checkbox', { name }) as HTMLInputElement
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Guardar modificadores' }))

describe('DishModifiersCard', () => {
  beforeEach(() => {
    onManage.mockReset()
    vi.mocked(loadGroups)
      .mockReset()
      .mockResolvedValue([shared(SALSA), shared(QUESO), shared(PAN)])
    vi.mocked(loadDishGroups).mockReset().mockResolvedValue([QUESO, SALSA])
    vi.mocked(saveDishGroups).mockReset().mockResolvedValue(undefined)
  })

  afterEach(cleanup)

  it('shows every group and ticks the ones of the dish', async () => {
    show()
    expect(await screen.findByRole('heading', { name: 'Modificadores' })).toBeTruthy()
    await screen.findAllByRole('checkbox')
    expect(box(/^Salsa.*elige 1: dulce \/ picante/).checked).toBe(true)
    expect(box(/^Extra de queso.*opcional.*\+1,50/).checked).toBe(true)
    expect(box(/^Pan/).checked).toBe(false)
    expect(loadDishGroups).toHaveBeenCalledWith('d1')
  })

  it('explains a group with a range and an optional one with several options', async () => {
    vi.mocked(loadDishGroups).mockResolvedValue([
      { ...SALSA, max_choices: 2 },
      { ...SALSA, id: 'g4', name: 'Extras', min_choices: 0 },
    ])
    show()
    await screen.findAllByRole('checkbox')
    expect(box(/^Salsa.*elige 1–2: dulce \/ picante/)).toBeTruthy()
    expect(box(/^Extras.*opcional: dulce \/ picante/)).toBeTruthy()
  })

  it('saves nothing until the button is pressed, then the old groups first and the new after', async () => {
    show()
    await screen.findAllByRole('checkbox')
    fireEvent.click(box(/^Pan/))
    expect(saveDishGroups).not.toHaveBeenCalled()
    save()
    expect(await screen.findByText('Modificadores guardados.')).toBeTruthy()
    expect(saveDishGroups).toHaveBeenCalledWith('d1', [input(QUESO), input(SALSA), input(PAN)])
  })

  it('leaves out an unticked group', async () => {
    show()
    await screen.findAllByRole('checkbox')
    fireEvent.click(box(/^Extra de queso/))
    save()
    await screen.findByText('Modificadores guardados.')
    expect(saveDishGroups).toHaveBeenCalledWith('d1', [input(SALSA)])
  })

  it.each<ApiErrorKind>(['unauthorized', 'forbidden', 'invalid', 'server', 'network'])(
    'shows an error and keeps the ticks when the save fails: %s',
    async (kind) => {
      vi.mocked(saveDishGroups).mockRejectedValue(new ApiError(kind))
      show()
      await screen.findAllByRole('checkbox')
      fireEvent.click(box(/^Pan/))
      save()
      expect(await screen.findByRole('alert')).toBeTruthy()
      expect(box(/^Pan/).checked).toBe(true)
      expect(screen.queryByText('Modificadores guardados.')).toBeNull()
    },
  )

  it('saves once when the button is pressed twice', async () => {
    vi.mocked(saveDishGroups).mockReturnValue(new Promise(() => {}))
    show()
    await screen.findAllByRole('checkbox')
    save()
    save()
    expect(saveDishGroups).toHaveBeenCalledTimes(1)
  })

  it('offers no save when the groups of the dish are unknown, so none is lost', async () => {
    vi.mocked(loadDishGroups).mockRejectedValue(new ApiError('server'))
    show()
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Guardar modificadores' })).toBeNull()
  })

  it('goes to the groups of the bar', async () => {
    vi.mocked(loadGroups).mockResolvedValue([])
    vi.mocked(loadDishGroups).mockResolvedValue([])
    show()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Gestionar grupos de modificadores' }),
    )
    expect(onManage).toHaveBeenCalledTimes(1)
  })
})
