import { ApiError, unauthorizedError } from '../../shared/api/errors'
import { send } from '../../shared/api/http'
import {
  formatEuros,
  parseEuros,
  hasTexts,
  translationFields,
  TRANSLATED_LOCALES,
  type AllergenRow,
  type Channel,
  type DishForm,
  type TranslatedLocale,
} from './dish-form'

const CATALOG = '/api/v1'
const JSON_HEADERS = { 'Content-Type': 'application/json' }

export type Photo = { url: string; thumb_url: string }

export type CartaCategory = { id: string; slug: string; name: string; sort: number; count: number }

export type CartaDish = {
  id: string
  name: string
  category: string
  prices_cents: number[]
  allergens: string[]
  allergens_confirmed: boolean
  photo: Photo | null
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
  variants: { id?: string; name: string; price_cents: number; vat_rate_bp?: number }[]
  allergens: AllergenRow[]
  photo: Photo | null
  translations: Partial<
    Record<TranslatedLocale, { name: string | null; description: string | null }>
  >
}

export const DAILY_KINDS = ['plato_del_dia', 'temporada', 'de_la_casa'] as const
export type DailyKind = (typeof DAILY_KINDS)[number]

/** One dish picked for a kind of Hoy en la barra, with the note the guests read next to it. */
export type DailyPick = { kind: DailyKind; product_id: string; note: string }

async function call(path: string, init: RequestInit = {}): Promise<unknown> {
  const response = await send(`${CATALOG}${path}`, init)
  if (response === null) throw new ApiError('network')
  if (response.status === 401) throw unauthorizedError()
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
const post = (body: unknown): RequestInit => ({
  method: 'POST',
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

const textsOf = (detail: DishDetail, locale: TranslatedLocale) => ({
  name: detail.translations[locale]?.name ?? '',
  description: detail.translations[locale]?.description ?? '',
})

function dishFormOf(detail: DishDetail): DishForm {
  return {
    category: detail.category,
    name: detail.name,
    translations: {
      gl: textsOf(detail, 'gl'),
      en: textsOf(detail, 'en'),
      pt: textsOf(detail, 'pt'),
    },
    photoUrl: detail.photo?.thumb_url ?? null,
    description: detail.description ?? '',
    badge: detail.badge ?? '',
    variants: detail.variants.map((variant) => ({
      ...(typeof variant.id === 'string' && { id: variant.id }),
      name: variant.name,
      price: formatEuros(variant.price_cents),
      ...(variant.vat_rate_bp !== undefined && { vatRateBp: variant.vat_rate_bp }),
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

/** The dishes picked for one business day. Without a date the API uses the business day of now. */
export async function loadDailyPicks(date: string): Promise<DailyPick[]> {
  const query = date === '' ? '' : `?date=${date}`
  const body = (await call(`/admin/daily-features${query}`)) as {
    items?: { kind: DailyKind; product_id: string; note: string | null }[]
  } | null
  if (!body || !Array.isArray(body.items)) throw new ApiError('contract')
  return body.items.map((item) => ({
    kind: item.kind,
    product_id: item.product_id,
    note: item.note ?? '',
  }))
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

export function saveDailyPicks(date: string, picks: DailyPick[]): Promise<unknown> {
  const items = picks.map((pick) => ({
    kind: pick.kind,
    product_id: pick.product_id,
    note: pick.note.trim() === '' ? null : pick.note.trim(),
  }))
  return call('/daily-features', json(date === '' ? { items } : { date, items }))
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
function variantsBody(
  form: DishForm,
): { name: string; price_cents: number; vat_rate_bp?: number }[] {
  return form.variants.map((row) => {
    const priceCents = parseEuros(row.price)
    if (priceCents === null) throw new ApiError('contract')
    return {
      name: row.name.trim(),
      price_cents: priceCents,
      ...(row.vatRateBp !== undefined && { vat_rate_bp: row.vatRateBp }),
    }
  })
}

/** Asks for a signed address, sends the file straight to the storage with it and confirms the upload. */
async function uploadPhoto(productId: string, photo: File): Promise<void> {
  const ticket = (await call(
    `/products/${productId}/media`,
    post({ content_type: photo.type, bytes: photo.size }),
  )) as { media_id?: string; upload_url?: string } | null
  if (typeof ticket?.media_id !== 'string' || typeof ticket.upload_url !== 'string')
    throw new ApiError('contract')
  const sent = await fetch(ticket.upload_url, {
    method: 'PUT',
    headers: { 'Content-Type': photo.type },
    body: photo,
  }).catch(() => null)
  if (sent === null) throw new ApiError('network')
  if (!sent.ok) throw new ApiError('server')
  await call(`/products/${productId}/media/${ticket.media_id}/confirm`, post({}))
}

/**
 * Saves a dish in the order the API needs: a new dish starts hidden, so its allergens can be saved
 * before it is published. Prices, allergens, translations and photo follow, and the channel comes last.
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
  for (const locale of TRANSLATED_LOCALES) {
    const texts = form.translations[locale]
    if (dishId === null && !hasTexts(texts)) continue
    await call(`/translations/product/${id}`, json({ locale, fields: translationFields(texts) }))
  }
  if (photo !== null) await uploadPhoto(id, photo)
  await call(`/products/${id}`, patch({ channel: form.channel }))
  return id
}
