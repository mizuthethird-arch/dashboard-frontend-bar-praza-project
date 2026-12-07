import { useId, useState, type FormEvent } from 'react'
import { ApiError } from '../../shared/api/errors'
import { EU_ALLERGENS, type AllergenCode } from './allergens'
import { saveDish, type CartaCategory } from './carta-api'
import {
  CHANNELS,
  MAX_VARIANTS,
  PHOTO_TYPES,
  TRANSLATED_LOCALES,
  isPublicChannel,
  photoProblem,
  validateDish,
  type Channel,
  type DishErrors,
  type DishForm,
  type TranslatedLocale,
} from './dish-form'
import {
  BUTTON,
  BUTTON_PRIMARY,
  BUTTON_SMALL,
  CARD,
  CARD_TITLE,
  CHECK,
  ERROR_TEXT,
  FIELD,
  INPUT,
  NOTE_TEXT,
} from './ui'

const CHANNEL_LABELS: Record<Channel, string> = {
  all: 'Carta completa',
  app: 'Solo app',
  bar: 'Solo barra',
  hidden: 'Oculto',
}

const LOCALE_LABELS: Record<TranslatedLocale, string> = {
  gl: 'Gallego',
  en: 'Inglés',
  pt: 'Portugués',
}

const SAVE_FAILED = 'No se pudo guardar todo el plato. Revisa los datos y guárdalo de nuevo.'

export function ProductForm({
  initial,
  dishId,
  categories,
  onSaved,
  onCancel,
}: {
  initial: DishForm
  dishId: string | null
  categories: CartaCategory[]
  onSaved: () => void
  onCancel: () => void
}) {
  const [form, setForm] = useState<DishForm>(initial)
  const [photo, setPhoto] = useState<File | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [errors, setErrors] = useState<DishErrors>({})
  const [failure, setFailure] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const ids = {
    name: useId(),
    category: useId(),
    channel: useId(),
    description: useId(),
    badge: useId(),
    photo: useId(),
  }

  const set = <K extends keyof DishForm>(key: K, value: DishForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }))

  const toggleAllergen = (code: AllergenCode) => {
    const current = form.allergens ?? []
    const isOn = current.some((item) => item.code === code)
    set(
      'allergens',
      isOn
        ? current.filter((item) => item.code !== code)
        : [...current, { code, may_contain: false }],
    )
  }

  const onPhoto = (file: File | undefined) => {
    setPhotoError(null)
    setPhoto(null)
    if (file === undefined) return
    const problem = photoProblem(file)
    if (problem !== null) return setPhotoError(problem)
    setPhoto(file)
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const found = validateDish(form)
    setErrors(found)
    setFailure(null)
    if (Object.keys(found).length > 0) return
    setSaving(true)
    try {
      await saveDish(form, dishId, photo)
      onSaved()
    } catch (error) {
      setFailure(
        error instanceof ApiError && error.kind === 'network' ? error.message : SAVE_FAILED,
      )
    } finally {
      setSaving(false)
    }
  }

  const allergensKnown = form.allergens !== null
  const publicChannel = isPublicChannel(form.channel)

  return (
    <form onSubmit={submit} noValidate className={`${CARD} [font:var(--text-body)]`}>
      <h2 className={CARD_TITLE}>{dishId === null ? 'Nuevo plato' : 'Editar plato'}</h2>

      <label htmlFor={ids.name} className={FIELD}>
        Nombre en español
        <input
          className={INPUT}
          id={ids.name}
          value={form.name}
          onChange={(e) => set('name', e.target.value)}
          maxLength={80}
        />
        {errors.name && (
          <span role="alert" className={ERROR_TEXT}>
            {errors.name}
          </span>
        )}
      </label>

      {TRANSLATED_LOCALES.map((locale) => (
        <label key={locale} className={FIELD}>
          Nombre en {LOCALE_LABELS[locale].toLowerCase()}
          <input
            className={INPUT}
            value={form.translations[locale]}
            onChange={(e) =>
              set('translations', { ...form.translations, [locale]: e.target.value })
            }
            maxLength={80}
          />
        </label>
      ))}

      <label htmlFor={ids.category} className={FIELD}>
        Categoría
        <select
          className={INPUT}
          id={ids.category}
          value={form.category}
          onChange={(e) => set('category', e.target.value)}
        >
          <option value="">Elige una categoría</option>
          {categories.map((category) => (
            <option key={category.id} value={category.slug}>
              {category.name}
            </option>
          ))}
        </select>
        {errors.category && (
          <span role="alert" className={ERROR_TEXT}>
            {errors.category}
          </span>
        )}
      </label>

      <label htmlFor={ids.description} className={FIELD}>
        Descripción
        <textarea
          className={`${INPUT} min-h-24 py-3`}
          id={ids.description}
          value={form.description ?? ''}
          onChange={(e) => set('description', e.target.value)}
          maxLength={500}
        />
      </label>

      <label htmlFor={ids.badge} className={FIELD}>
        Etiqueta
        <input
          className={INPUT}
          id={ids.badge}
          value={form.badge}
          onChange={(e) => set('badge', e.target.value)}
          maxLength={20}
        />
      </label>

      <fieldset className="flex flex-col gap-2">
        <legend className={FIELD}>Precios en euros</legend>
        {form.variants.map((row, index) => (
          <div key={index} className="flex flex-wrap gap-2">
            <input
              className={`${INPUT} min-w-40 flex-1`}
              aria-label={`Nombre del precio ${index + 1}`}
              value={row.name}
              onChange={(e) =>
                set(
                  'variants',
                  form.variants.map((item, i) =>
                    i === index ? { ...item, name: e.target.value } : item,
                  ),
                )
              }
            />
            <input
              className={`${INPUT} min-w-40 flex-1`}
              aria-label={`Importe del precio ${index + 1}`}
              inputMode="decimal"
              value={row.price}
              onChange={(e) =>
                set(
                  'variants',
                  form.variants.map((item, i) =>
                    i === index ? { ...item, price: e.target.value } : item,
                  ),
                )
              }
            />
            {form.variants.length > 1 && (
              <button
                type="button"
                className={BUTTON_SMALL}
                onClick={() =>
                  set(
                    'variants',
                    form.variants.filter((_, i) => i !== index),
                  )
                }
              >
                Quitar precio
              </button>
            )}
          </div>
        ))}
        {form.variants.length < MAX_VARIANTS && (
          <button
            type="button"
            className={`${BUTTON_SMALL} self-start`}
            onClick={() => set('variants', [...form.variants, { name: '', price: '' }])}
          >
            Añadir precio
          </button>
        )}
        {errors.variants && (
          <span role="alert" className={ERROR_TEXT}>
            {errors.variants}
          </span>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className={FIELD}>Alérgenos</legend>
        <p className={NOTE_TEXT}>
          {allergensKnown
            ? 'Alérgenos confirmados.'
            : 'Alérgenos sin confirmar: el plato no se publica.'}
        </p>
        <button
          type="button"
          className={`${BUTTON_SMALL} self-start`}
          onClick={() => set('allergens', form.allergens ?? [])}
        >
          Confirmar alérgenos
        </button>
        {EU_ALLERGENS.map((allergen) => (
          <label key={allergen.code} className={CHECK}>
            <input
              type="checkbox"
              className="size-5 accent-olive"
              checked={form.allergens?.some((item) => item.code === allergen.code) ?? false}
              onChange={() => toggleAllergen(allergen.code)}
            />
            {allergen.label}
          </label>
        ))}
      </fieldset>

      <label htmlFor={ids.channel} className={FIELD}>
        Dónde se ve
        <select
          className={INPUT}
          id={ids.channel}
          value={form.channel}
          onChange={(e) => set('channel', e.target.value as Channel)}
        >
          {CHANNELS.map((channel) => (
            <option key={channel} value={channel}>
              {CHANNEL_LABELS[channel]}
            </option>
          ))}
        </select>
        {publicChannel && !allergensKnown && (
          <span role="alert" className={ERROR_TEXT}>
            Confirma los alérgenos antes de publicar.
          </span>
        )}
        {errors.publish && (
          <span role="alert" className={ERROR_TEXT}>
            {errors.publish}
          </span>
        )}
      </label>

      <label htmlFor={ids.photo} className={FIELD}>
        Foto del plato
        <input
          className={INPUT}
          id={ids.photo}
          type="file"
          accept={PHOTO_TYPES.join(',')}
          onChange={(e) => onPhoto(e.target.files?.[0])}
        />
        {photoError && (
          <span role="alert" className={ERROR_TEXT}>
            {photoError}
          </span>
        )}
      </label>

      {failure !== null && (
        <p role="alert" className={ERROR_TEXT}>
          {failure}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <button type="submit" className={BUTTON_PRIMARY} disabled={saving}>
          Guardar plato
        </button>
        <button type="button" className={BUTTON} onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </form>
  )
}
