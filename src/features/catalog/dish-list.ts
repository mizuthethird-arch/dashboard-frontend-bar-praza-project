import { EU_ALLERGENS } from './allergens'
import type { CartaDish } from './carta-api'
import { formatEuros } from './dish-form'

export type DishFilter = {
  category: string
  query: string
  availability: 'all' | 'available' | 'soldout'
  visibility: 'all' | 'app' | 'bar' | 'hidden'
  allergen: string
}

export const emptyFilter = (category: string): DishFilter => ({
  category,
  query: '',
  availability: 'all',
  visibility: 'all',
  allergen: '',
})

/** Where a dish is shown, from the channels the catalog API lists for it. */
export function visibilityOf(dish: CartaDish): 'all' | 'app' | 'bar' | 'hidden' {
  const app = dish.channel_visibility.includes('app')
  const bar = dish.channel_visibility.includes('bar')
  if (app && bar) return 'all'
  if (app) return 'app'
  if (bar) return 'bar'
  return 'hidden'
}

export const VISIBILITY_TEXT = {
  all: 'Todos',
  app: 'App y web',
  bar: 'Solo en barra',
  hidden: 'Oculto',
} as const

/** The dishes of the chosen category that match the search and the three selectors. */
export function filterDishes(dishes: CartaDish[], filter: DishFilter): CartaDish[] {
  const query = filter.query.trim().toLowerCase()
  return dishes.filter((dish) => {
    if (dish.category !== filter.category) return false
    if (query !== '' && !dish.name.toLowerCase().includes(query)) return false
    if (filter.availability === 'available' && !dish.is_available) return false
    if (filter.availability === 'soldout' && dish.is_available) return false
    if (filter.visibility !== 'all' && visibilityOf(dish) !== filter.visibility) return false
    return filter.allergen === '' || !dish.allergens.includes(filter.allergen)
  })
}

export const priceText = (dish: CartaDish) =>
  dish.prices_cents.map((cents) => `${formatEuros(cents)} €`).join(' · ')

export const allergenText = (dish: CartaDish) =>
  EU_ALLERGENS.filter((item) => dish.allergens.includes(item.code))
    .map((item) => item.label)
    .join(', ')
