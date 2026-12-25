import { isRecord } from '../auth/device'
import type { AllergenCode } from './allergens'

export type OptionAllergen = { code: AllergenCode; may_contain: boolean }

export type Modifier = {
  id: string
  name: string
  price_delta_cents: number
  /** Null while nobody has said them. */
  allergens?: OptionAllergen[] | null
  /** Only an option of a combo can be sold out. */
  is_available?: boolean
}

export type ModifierGroup = {
  id: string
  name: string
  min_choices: number
  max_choices: number
  modifiers: Modifier[]
}

/** A group as it is saved. Without an id it is a new one. */
export type GroupInput = {
  id?: string
  name: string
  min_choices: number
  max_choices: number
  modifiers: { name: string; price_delta_cents: number; allergens: OptionAllergen[] | null }[]
}

export const toInput = (group: ModifierGroup): GroupInput => ({
  id: group.id,
  name: group.name,
  min_choices: group.min_choices,
  max_choices: group.max_choices,
  modifiers: group.modifiers.map(({ name, price_delta_cents, allergens = null }) => ({
    name,
    price_delta_cents,
    allergens,
  })),
})

const isAllergen = (row: unknown): row is OptionAllergen =>
  isRecord(row) && typeof row.code === 'string' && typeof row.may_contain === 'boolean'

export function isModifier(row: unknown): row is Modifier {
  return (
    isRecord(row) &&
    typeof row.id === 'string' &&
    typeof row.name === 'string' &&
    typeof row.price_delta_cents === 'number' &&
    (row.allergens == null || (Array.isArray(row.allergens) && row.allergens.every(isAllergen)))
  )
}

export function isModifierGroup(row: unknown): row is ModifierGroup {
  return (
    isRecord(row) &&
    typeof row.id === 'string' &&
    typeof row.name === 'string' &&
    typeof row.min_choices === 'number' &&
    typeof row.max_choices === 'number' &&
    Array.isArray(row.modifiers) &&
    row.modifiers.every(isModifier)
  )
}
