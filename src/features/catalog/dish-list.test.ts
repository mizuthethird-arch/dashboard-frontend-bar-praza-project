import { describe, expect, it } from 'vitest'
import type { CartaDish } from './carta-api'
import { allergenText, emptyFilter, filterDishes, priceText, visibilityOf } from './dish-list'

const dish = (over: Partial<CartaDish>): CartaDish => ({
  id: 'd',
  name: 'Pulpo',
  category: 'raciones',
  prices_cents: [1900, 1100],
  allergens: ['moluscos', 'gluten'],
  allergens_confirmed: true,
  photo: null,
  is_available: true,
  badge: null,
  channel_visibility: ['app', 'bar'],
  ...over,
})

describe('dish list helpers', () => {
  it('reads where a dish is shown from its channels', () => {
    expect(visibilityOf(dish({}))).toBe('all')
    expect(visibilityOf(dish({ channel_visibility: ['app'] }))).toBe('app')
    expect(visibilityOf(dish({ channel_visibility: ['bar'] }))).toBe('bar')
    expect(visibilityOf(dish({ channel_visibility: [] }))).toBe('hidden')
  })

  it('writes the prices in euros and the allergens by name in the Annex II order', () => {
    expect(priceText(dish({}))).toBe('19,00 € · 11,00 €')
    expect(allergenText(dish({}))).toBe('Gluten, Moluscos')
    expect(allergenText(dish({ allergens: [] }))).toBe('')
  })

  it('keeps only the dishes of the category that match every filter', () => {
    const dishes = [
      dish({ id: 'a' }),
      dish({ id: 'b', category: 'postres' }),
      dish({ id: 'c', name: 'Flan', is_available: false, allergens: [] }),
    ]
    const base = emptyFilter('raciones')
    expect(filterDishes(dishes, base).map((d) => d.id)).toEqual(['a', 'c'])
    expect(filterDishes(dishes, { ...base, query: ' FLA ' }).map((d) => d.id)).toEqual(['c'])
    expect(filterDishes(dishes, { ...base, availability: 'available' }).map((d) => d.id)).toEqual([
      'a',
    ])
    expect(filterDishes(dishes, { ...base, availability: 'soldout' }).map((d) => d.id)).toEqual([
      'c',
    ])
    expect(filterDishes(dishes, { ...base, allergen: 'gluten' }).map((d) => d.id)).toEqual(['c'])
    expect(filterDishes(dishes, { ...base, visibility: 'hidden' })).toEqual([])
  })
})
