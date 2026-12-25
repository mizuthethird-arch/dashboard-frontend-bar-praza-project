import { describe, expect, it } from 'vitest'
import {
  emptyGroup,
  groupFormOf,
  groupProblem,
  groupSummary,
  toGroupInput,
  type GroupForm,
} from './group-form'

const contains = (code: 'leche') => ({ code, may_contain: false })

const form = (extra: Partial<GroupForm> = {}): GroupForm => ({
  productId: 'd1',
  name: 'Salsa',
  min: '1',
  max: '1',
  options: [
    { name: 'Dulce', price: '', allergens: null },
    { name: 'Picante', price: '0,50', allergens: [] },
  ],
  ...extra,
})

const RANGE = 'El mínimo y el máximo son números enteros de 0 a 10.'
const OPTION = 'Cada opción necesita un nombre y un suplemento en euros, como 1,50.'

const shared = {
  id: 'g1',
  name: 'Extras',
  min_choices: 0,
  max_choices: 2,
  modifiers: [
    { id: 'm1', name: 'Queso', price_delta_cents: 150, allergens: [contains('leche')] },
    { id: 'm2', name: 'Cebolla', price_delta_cents: 0, allergens: null },
  ],
  products: [
    { id: 'd1', name: 'Pulpo' },
    { id: 'd2', name: 'Raxo' },
  ],
}

describe('the group form', () => {
  it('starts with one choice to make and one empty option', () => {
    expect(emptyGroup()).toEqual({
      productId: '',
      name: '',
      min: '1',
      max: '1',
      options: [{ name: '', price: '', allergens: null }],
    })
  })

  it('shows a saved group as typed text and gives back the same group', () => {
    const typed = groupFormOf(shared)
    expect(typed).toMatchObject({ id: 'g1', productId: 'd1', name: 'Extras', min: '0', max: '2' })
    expect(typed.options[0]).toEqual({
      name: 'Queso',
      price: '1,50',
      allergens: [contains('leche')],
    })
    expect(toGroupInput(typed)).toEqual({
      id: 'g1',
      name: 'Extras',
      min_choices: 0,
      max_choices: 2,
      modifiers: [
        { name: 'Queso', price_delta_cents: 150, allergens: [contains('leche')] },
        { name: 'Cebolla', price_delta_cents: 0, allergens: null },
      ],
    })
  })

  it('has null for an option whose allergens the service does not send', () => {
    const modifiers = [{ id: 'm1', name: 'Queso', price_delta_cents: 150 }]
    const typed = groupFormOf({ ...shared, modifiers })
    expect(typed.options).toEqual([{ name: 'Queso', price: '1,50', allergens: null }])
  })

  it('sends trimmed names, whole cents, 0 for an empty price and no id for a new group', () => {
    const input = toGroupInput(
      form({
        name: ' Salsa ',
        options: [{ name: ' Dulce ', price: ' ', allergens: null }, form().options[1]!],
      }),
    )
    expect(input).toEqual({
      name: 'Salsa',
      min_choices: 1,
      max_choices: 1,
      modifiers: [
        { name: 'Dulce', price_delta_cents: 0, allergens: null },
        { name: 'Picante', price_delta_cents: 50, allergens: [] },
      ],
    })
    expect(input).not.toHaveProperty('id')
  })
})

describe('groupProblem', () => {
  it('accepts a complete group, also an optional one that takes every option', () => {
    expect(groupProblem(form())).toBeNull()
    expect(groupProblem(form({ min: '0', max: '2' }))).toBeNull()
  })

  it.each<[string, Partial<GroupForm>, string]>([
    ['a blank name', { name: '  ' }, 'Escribe el nombre del grupo.'],
    ['no dish', { productId: '' }, 'Elige el plato que lleva el grupo.'],
    ['an empty minimum', { min: '' }, RANGE],
    ['letters', { max: 'dos' }, RANGE],
    ['decimals', { min: '0,5' }, RANGE],
    ['a negative minimum', { min: '-1' }, RANGE],
    ['a maximum over 10', { max: '11' }, RANGE],
    ['a maximum of 0', { min: '0', max: '0' }, RANGE],
    [
      'a minimum over the maximum',
      { min: '2', max: '1' },
      'El mínimo no puede ser mayor que el máximo.',
    ],
    [
      'a maximum over the options',
      { max: '3' },
      'El máximo no puede ser mayor que el número de opciones.',
    ],
    ['an option without a name', { options: [{ name: ' ', price: '1', allergens: null }] }, OPTION],
    ['a price in letters', { options: [{ name: 'Dulce', price: 'uno', allergens: null }] }, OPTION],
    ['a negative price', { options: [{ name: 'Dulce', price: '-1', allergens: null }] }, OPTION],
    [
      'a repeated option',
      {
        options: [
          { name: 'Dulce', price: '', allergens: null },
          { name: ' Dulce ', price: '1', allergens: null },
        ],
      },
      'Cada opción va una sola vez.',
    ],
  ])('refuses %s', (_name, extra, message) => {
    expect(groupProblem(form(extra))).toBe(message)
  })

  it('says only the first problem', () => {
    expect(groupProblem(emptyGroup())).toBe('Escribe el nombre del grupo.')
  })
})

describe('groupSummary', () => {
  it.each([
    [1, 1, 'Elige 1 · obligatorio'],
    [2, 2, 'Elige 2 · obligatorio'],
    [0, 1, '0–1 · opcional'],
    [1, 2, '1–2 · obligatorio'],
  ])('writes %i to %i as %s', (min_choices, max_choices, text) => {
    expect(groupSummary({ ...shared, min_choices, max_choices })).toBe(text)
  })
})
