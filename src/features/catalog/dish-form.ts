import type { AllergenCode } from './allergens'

/** One allergen of a dish: may_contain is kept as the server has it, so saving does not change it. */
export type AllergenRow = { code: AllergenCode; may_contain: boolean }

export const CHANNELS = ['all', 'app', 'bar', 'hidden'] as const
export type Channel = (typeof CHANNELS)[number]

/** The channels whose guests see the dish. A dish in them needs its allergens saved first. */
const PUBLIC_CHANNELS: readonly Channel[] = ['all', 'app']

export const TRANSLATED_LOCALES = ['gl', 'en', 'pt'] as const
export type TranslatedLocale = (typeof TRANSLATED_LOCALES)[number]

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export const MAX_PHOTO_BYTES = 8 * 1024 * 1024

/** The photo is only sent when it is one of the three image types and at most 8 MB. */
export function photoProblem(file: File): string | null {
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type) || file.size > MAX_PHOTO_BYTES) {
    return 'La foto tiene que ser JPEG, PNG o WebP de 8 MB como máximo.'
  }
  return null
}

export const MAX_VARIANTS = 10
export const MAX_PER_KIND = 6

/** The name and description of a dish in one language. */
export type TranslatedTexts = { name: string; description: string }

/** The VAT rates a price can carry, in basis points: 1000 is 10%. */
export const VAT_RATES = [1000, 2100] as const

/** One price; id is the catalog id of a saved price, which the recipe refers to. Without a VAT rate it is 10%. */
export type VariantRow = { id?: string; name: string; price: string; vatRateBp?: number }

/**
 * The dish as the form edits it. `allergens` is null until the owner saves them: null means unknown,
 * an empty list means "no allergens", and the dish stays unpublished while it is null.
 */
export type DishForm = {
  category: string
  name: string
  translations: Record<TranslatedLocale, TranslatedTexts>
  /** The 400 px photo already saved, or null when the dish has none. */
  photoUrl: string | null
  /** null when the description was not loaded: it is then left as it is on the server. */
  description: string | null
  badge: string
  variants: VariantRow[]
  allergens: AllergenRow[] | null
  channel: Channel
}

export type DishErrors = Partial<Record<'name' | 'category' | 'variants' | 'publish', string>>

export const UNCONFIRMED_ALLERGENS_MESSAGE =
  'Guarda los alérgenos del plato antes de publicarlo. Sin ellos no se muestra en la carta.'

/** Shows whole cents as the euros a person types, such as 12,50. */
export function formatEuros(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',')
}

/** Reads a price typed in euros ("12,50" or "12.5") as whole cents. Anything else is not a price. */
export function parseEuros(text: string): number | null {
  const normalized = text.trim().replace(',', '.')
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(normalized)) return null
  return Math.round(Number(normalized) * 100)
}

/** Reads a supplement typed in euros. Nothing typed is no supplement. */
export const parseSupplement = (text: string): number | null =>
  text.trim() === '' ? 0 : parseEuros(text)

export function isPublicChannel(channel: Channel): boolean {
  return PUBLIC_CHANNELS.includes(channel)
}

/** The first problems of the form, one message per field. An empty object means the form can be saved. */
export function validateDish(form: DishForm): DishErrors {
  const errors: DishErrors = {}
  if (form.name.trim() === '') errors.name = 'Escribe el nombre en español.'
  if (form.category === '') errors.category = 'Elige una categoría.'
  if (form.variants.length === 0) {
    errors.variants = 'Añade al menos un precio.'
  } else if (
    form.variants.some((row) => row.name.trim() === '' || parseEuros(row.price) === null)
  ) {
    errors.variants = 'Cada precio necesita un nombre y un importe en euros, como 12,50.'
  }
  if (isPublicChannel(form.channel) && form.allergens === null)
    errors.publish = UNCONFIRMED_ALLERGENS_MESSAGE
  return errors
}

const emptyTexts = (): TranslatedTexts => ({ name: '', description: '' })

/** The texts of one language as the translations endpoint takes them. An empty text deletes it. */
export function translationFields(texts: TranslatedTexts): TranslatedTexts {
  return { name: texts.name.trim(), description: texts.description.trim() }
}

/** A language is worth sending when something was typed, or when the dish exists and a text may have been cleared. */
export function hasTexts(texts: TranslatedTexts): boolean {
  return texts.name.trim() !== '' || texts.description.trim() !== ''
}

export function emptyDish(category: string): DishForm {
  return {
    category,
    name: '',
    translations: { gl: emptyTexts(), en: emptyTexts(), pt: emptyTexts() },
    photoUrl: null,
    description: '',
    badge: '',
    variants: [{ name: 'Única', price: '' }],
    allergens: null,
    channel: 'hidden',
  }
}
