import { isRecord } from '../auth/device'
import { callCatalog, listOf } from './catalog-call'
import { isModifier } from './modifier-groups'

export type BundleLocale = 'gl' | 'en' | 'pt'

/** The texts of a combo in one language. The courses go in the order of the combo and null shows in Spanish. */
export type BundleTexts = {
  name: string | null
  description: string | null
  courses: (string | null)[]
}

export type BundleInput = {
  name: string
  description: string | null
  price_cents: number
  is_active: boolean
  /** ISO weekdays: 1 is Monday. */
  days: number[]
  starts_at: string
  ends_at: string
  /** The first and the last day on sale, YYYY-MM-DD. Null is no limit. */
  starts_on: string | null
  ends_on: string | null
  translations: Record<BundleLocale, BundleTexts>
  courses: { name: string; options: { variant_id: string; price_delta_cents: number }[] }[]
}

export type BundleOption = {
  id: string
  variant_id: string
  name: string
  price_delta_cents: number
}

export type Bundle = Omit<BundleInput, 'courses'> & {
  id: string
  courses: { name: string; options: BundleOption[] }[]
}

/** One price of a dish that a combo can offer. */
export type Choice = { variantId: string; label: string }

const isCourse = (row: unknown) =>
  isRecord(row) &&
  typeof row.name === 'string' &&
  Array.isArray(row.options) &&
  row.options.every(isModifier)

const isBundle = (row: unknown): row is Bundle =>
  isRecord(row) &&
  typeof row.id === 'string' &&
  typeof row.name === 'string' &&
  typeof row.price_cents === 'number' &&
  Array.isArray(row.days) &&
  Array.isArray(row.courses) &&
  row.courses.every(isCourse)

type MenuDish = { name: string; variants: { id: string; name: string }[] }

const isMenuCategory = (row: unknown): row is { items: MenuDish[] } =>
  isRecord(row) &&
  Array.isArray(row.items) &&
  row.items.every((item) => isRecord(item) && Array.isArray(item.variants))

/** Every combo of the bar, the inactive ones too. */
export async function loadBundles(): Promise<Bundle[]> {
  return listOf((await callCatalog('/admin/bundles')).bundles, isBundle)
}

/** Creates a combo, or replaces the one with that id. */
export async function saveBundle(input: BundleInput, id: string | null): Promise<void> {
  if (id === null) await callCatalog('/bundles', 'POST', input)
  else await callCatalog(`/bundles/${encodeURIComponent(id)}`, 'PUT', input)
}

/** The dishes a combo can offer: only those on the public menu can be ordered. */
export async function loadChoices(): Promise<Choice[]> {
  const categories = listOf((await callCatalog('/menu')).categories, isMenuCategory)
  return categories
    .flatMap((category) => category.items)
    .flatMap((dish) =>
      dish.variants.map((variant) => ({
        variantId: variant.id,
        label: dish.variants.length > 1 ? `${dish.name} · ${variant.name}` : dish.name,
      })),
    )
}
