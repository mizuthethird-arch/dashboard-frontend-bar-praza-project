import { ApiError } from '../../shared/api/errors'
import { send } from '../../shared/api/http'
import {
  formatEuros,
  parseEuros,
  typedTranslations,
  type AllergenRow,
  type Channel,
  type DishForm,
  type TranslatedLocale,
} from './dish-form'

const CATALOG = '/api/v1'
const JSON_HEADERS = { 'Content-Type': 'application/json' }

export type CartaCategory = { id: string; slug: string; name: string; sort: number; count: number }

export type CartaDish = {
  id: string
  name: string
  category: string
  prices_cents: number[]
  allergens: string[]
  is_available: boolean
  badge: string | null
  channel_visibility: string[]
}

export type Carta = { categories: CartaCategory[]; items: CartaDish[] }

/** One dish as the admin detail endpoint returns it, with every field the form needs. */
export type DishDetail = {
  id: string
  category: string
  name: string
  description: string | null
  badge: string | null
  channel: Channel
  allergens_confirmed: boolean
  variants: { name: string; price_cents: number }[]
  allergens: AllergenRow[]
  translations: Partial<Record<TranslatedLocale, string | null>>
}

export type TodayPicks = {
  plato_del_dia: { id: string; name: string } | null
  specials: { id: string; name: string }[]
}

async function call(path: string, init: RequestInit = {}): Promise<unknown> {
  const response = await send(`${CATALOG}${path}`, init)
  if (response === null) throw new ApiError('network')
  if (response.status === 401) throw new ApiError('unauthorized')
  if (response.status === 403) throw new ApiError('forbidden')
  if (!response.ok) throw new ApiError('server')
  if (response.status === 204) return null
  return response.json().catch(() => {
    throw new ApiError('contract')
  })
}

const json = (body: unknown): RequestInit => ({
  method: 'PUT',
  headers: JSON_HEADERS,
  body: JSON.stringify(body),
})
const patch = (body: unknown): RequestInit => ({
  method: 'PATCH',
  headers: JSON_HEADERS,
  body: JSON.stringify(body),
})

function idOfCreated(body: unknown): string {
  const id = (body as { id?: unknown } | null)?.id
  if (typeof id !== 'string') throw new ApiError('contract')
  return id
}

export async function loadCarta(): Promise<Carta> {
  const body = (await call('/admin/products')) as Carta | null
  if (!body || !Array.isArray(body.categories) || !Array.isArray(body.items))
    throw new ApiError('contract')
  return body
}

function dishFormOf(detail: DishDetail): DishForm {
  return {
    category: detail.category,
    name: detail.name,
    translations: {
      gl: detail.translations.gl ?? '',
      en: detail.translations.en ?? '',
      pt: detail.translations.pt ?? '',
    },
    description: detail.description ?? '',
    badge: detail.badge ?? '',
    variants: detail.variants.map((variant) => ({
      name: variant.name,
      price: formatEuros(variant.price_cents),
    })),
    allergens: detail.allergens_confirmed ? detail.allergens : null,
    channel: detail.channel,
  }
}

/** Reads every field of one dish, so the form never shows a stale or missing value. */
export async function loadDishForm(id: string): Promise<DishForm> {
  const detail = (await call(`/admin/products/${id}`)) as DishDetail | null
  if (!detail || typeof detail.name !== 'string' || !Array.isArray(detail.variants))
    throw new ApiError('contract')
  return dishFormOf(detail)
}

export async function loadTodayPicks(): Promise<TodayPicks> {
  return (await call('/menu/today')) as TodayPicks
}

export function setAvailability(id: string, isAvailable: boolean): Promise<unknown> {
  return call(`/products/${id}/availability`, patch({ is_available: isAvailable }))
}

/** Writes the order of the categories: each one that moved gets its new position. */
export async function saveCategoryOrder(ordered: CartaCategory[]): Promise<void> {
  for (const [sort, category] of ordered.entries()) {
    if (category.sort !== sort) await call(`/categories/${category.id}`, patch({ sort }))
  }
}

export function saveDailyPicks(platoId: string | null, specialIds: string[]): Promise<unknown> {
  return call('/daily-features', json({ plato_del_dia: platoId, specials: specialIds }))
}

function dishBody(form: DishForm): Record<string, unknown> {
  const body: Record<string, unknown> = {
    category: form.category,
    name: form.name.trim(),
    badge: form.badge.trim() === '' ? null : form.badge.trim(),
  }
  if (form.description !== null)
    body['description'] = form.description.trim() === '' ? null : form.description.trim()
  return body
}

/** The prices in cents. A price that is not euros stops the save before anything is sent. */
function variantsBody(form: DishForm): { name: string; price_cents: number }[] {
  return form.variants.map((row) => {
    const priceCents = parseEuros(row.price)
    if (priceCents === null) throw new ApiError('contract')
    return { name: row.name.trim(), price_cents: priceCents }
  })
}

/**
 * Saves a dish in the order the API needs: a new dish starts hidden, so its allergens can be saved
 * before it is published. Prices, allergens, names and photo follow, and the channel comes last.
 */
export async function saveDish(
  form: DishForm,
  dishId: string | null,
  photo: File | null,
): Promise<string> {
  const variants = variantsBody(form)
  const id =
    dishId ??
    idOfCreated(
      await call('/products', {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify({ ...dishBody(form), channel: 'hidden' }),
      }),
    )
  if (dishId !== null) await call(`/products/${id}`, patch(dishBody(form)))
  await call(`/products/${id}/variants`, json({ variants }))
  if (form.allergens !== null) {
    const allergens = form.allergens.map((row) => ({
      code: row.code,
      may_contain: row.may_contain,
    }))
    await call(`/products/${id}/allergens`, json({ allergens }))
  }
  const translations = typedTranslations(form)
  if (Object.keys(translations).length > 0)
    await call(`/translations/products/${id}`, json({ translations }))
  if (photo !== null) {
    await call(`/products/${id}/media`, {
      method: 'POST',
      headers: { 'Content-Type': photo.type },
      body: photo,
    })
  }
  await call(`/products/${id}`, patch({ channel: form.channel }))
  return id
}
