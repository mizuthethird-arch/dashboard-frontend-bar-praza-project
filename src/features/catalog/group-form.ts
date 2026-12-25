import { formatEuros, parseSupplement } from './dish-form'
import type { GroupInput, ModifierGroup, OptionAllergen } from './modifier-groups'
import type { SharedGroup } from './modifiers-api'

export const MAX_OPTIONS = 20

export type OptionRow = { name: string; price: string; allergens: OptionAllergen[] | null }

export const emptyOption = (): OptionRow => ({ name: '', price: '', allergens: null })

/** A group as it is typed. productId is the dish it is saved through. */
export type GroupForm = {
  id?: string
  productId: string
  name: string
  min: string
  max: string
  options: OptionRow[]
}

export const emptyGroup = (): GroupForm => ({
  productId: '',
  name: '',
  min: '1',
  max: '1',
  options: [emptyOption()],
})

export const groupFormOf = (group: SharedGroup): GroupForm => ({
  id: group.id,
  productId: group.products[0]?.id ?? '',
  name: group.name,
  min: String(group.min_choices),
  max: String(group.max_choices),
  options: group.modifiers.map((modifier) => ({
    name: modifier.name,
    price: formatEuros(modifier.price_delta_cents),
    allergens: modifier.allergens ?? null,
  })),
})

const isCount = (text: string) => /^([0-9]|10)$/.test(text.trim())

/** The first thing to correct in the group, or null when it can be saved. */
export function groupProblem(form: GroupForm): string | null {
  if (form.name.trim() === '') return 'Escribe el nombre del grupo.'
  if (form.productId === '') return 'Elige el plato que lleva el grupo.'
  const [min, max] = [Number(form.min), Number(form.max)]
  if (!isCount(form.min) || !isCount(form.max) || max === 0)
    return 'El mínimo y el máximo son números enteros de 0 a 10.'
  if (min > max) return 'El mínimo no puede ser mayor que el máximo.'
  if (max > form.options.length) return 'El máximo no puede ser mayor que el número de opciones.'
  if (form.options.some((row) => row.name.trim() === '' || parseSupplement(row.price) === null))
    return 'Cada opción necesita un nombre y un suplemento en euros, como 1,50.'
  const names = form.options.map((row) => row.name.trim().toLowerCase())
  if (new Set(names).size < names.length) return 'Cada opción va una sola vez.'
  return null
}

export const toGroupInput = (form: GroupForm): GroupInput => ({
  ...(form.id !== undefined && { id: form.id }),
  name: form.name.trim(),
  min_choices: Number(form.min),
  max_choices: Number(form.max),
  modifiers: form.options.map((row) => ({
    name: row.name.trim(),
    price_delta_cents: parseSupplement(row.price) ?? 0,
    allergens: row.allergens,
  })),
})

/** The rule of a group in words: "Elige 1 · obligatorio", "0–1 · opcional". */
export function groupSummary({
  min_choices: min,
  max_choices: max,
}: Pick<ModifierGroup, 'min_choices' | 'max_choices'>): string {
  const count = min === max ? `Elige ${min}` : `${min}–${max}`
  return `${count} · ${min === 0 ? 'opcional' : 'obligatorio'}`
}
