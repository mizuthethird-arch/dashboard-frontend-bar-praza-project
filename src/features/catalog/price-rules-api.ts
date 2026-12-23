import { isRecord } from '../auth/device'
import { callCatalog, listOf } from './catalog-call'
import { isOfferWindow, type OfferWindow } from './offers'

const KINDS = ['percent', 'amount', 'fixed'] as const
const SCOPES = ['all', 'category', 'product', 'variant'] as const

export type RuleKind = (typeof KINDS)[number]
export type RuleScope = (typeof SCOPES)[number]

export type PriceRuleInput = OfferWindow & {
  name: string
  kind: RuleKind
  /** A percentage for percent, otherwise cents. */
  value: number
  scope: RuleScope
  target_id: string | null
  is_active: boolean
}

export type PriceRule = PriceRuleInput & { id: string; target_name: string | null }

/** One size of a dish on the menu, with its normal price. */
export type MenuSize = {
  id: string
  name: string
  price_cents: number
  dishId: string
  dishName: string
  category: string
}

const isTextOrNull = (value: unknown) => value === null || typeof value === 'string'

const isPriceRule = (row: unknown): row is PriceRule =>
  isRecord(row) &&
  typeof row.id === 'string' &&
  typeof row.name === 'string' &&
  KINDS.some((kind) => kind === row.kind) &&
  typeof row.value === 'number' &&
  SCOPES.some((scope) => scope === row.scope) &&
  isTextOrNull(row.target_id) &&
  isTextOrNull(row.target_name) &&
  typeof row.is_active === 'boolean' &&
  isOfferWindow(row)

type MenuCategory = {
  slug: string
  items: { id: string; name: string; variants: Pick<MenuSize, 'id' | 'name' | 'price_cents'>[] }[]
}

const isSize = (row: unknown) =>
  isRecord(row) &&
  typeof row.id === 'string' &&
  typeof row.name === 'string' &&
  typeof row.price_cents === 'number'

const isDish = (row: unknown) =>
  isRecord(row) &&
  typeof row.id === 'string' &&
  typeof row.name === 'string' &&
  Array.isArray(row.variants) &&
  row.variants.every(isSize)

const isMenuCategory = (row: unknown): row is MenuCategory =>
  isRecord(row) &&
  typeof row.slug === 'string' &&
  Array.isArray(row.items) &&
  row.items.every(isDish)

/** Every price rule of the bar, the paused ones too. */
export async function loadPriceRules(): Promise<PriceRule[]> {
  return listOf((await callCatalog('/admin/price-rules')).price_rules, isPriceRule)
}

/** Creates a rule, or replaces the one with that id. */
export async function savePriceRule(input: PriceRuleInput, id: string | null): Promise<void> {
  if (id === null) await callCatalog('/price-rules', 'POST', input)
  else await callCatalog(`/price-rules/${encodeURIComponent(id)}`, 'PUT', input)
}

/** Every size on the public menu, in its order: only those can be ordered. */
export async function loadMenuSizes(): Promise<MenuSize[]> {
  const categories = listOf((await callCatalog('/menu')).categories, isMenuCategory)
  return categories.flatMap((category) =>
    category.items.flatMap((dish) =>
      dish.variants.map(({ id, name, price_cents }) => ({
        id,
        name,
        price_cents,
        dishId: dish.id,
        dishName: dish.name,
        category: category.slug,
      })),
    ),
  )
}
