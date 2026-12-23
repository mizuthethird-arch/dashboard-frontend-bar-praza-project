import { useId, useState, type FormEvent } from 'react'
import { ApiError } from '../../shared/api/errors'
import { DishModifiersCard } from './DishModifiersCard'
import { DishThumb } from './DishThumb'
import { TextDraftCard } from './TextDraftCard'
import { RecipeCard } from './RecipeCard'
import { CheckIcon, PlusIcon, WarningIcon } from './icons'
import type { TextDraft } from './text-drafts-api'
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
  VAT_RATES,
} from './dish-form'
import {
  BANNER,
  BUTTON,
  BUTTON_PRIMARY,
  BUTTON_SMALL,
  CARD,
  CARD_TITLE,
  EYEBROW,
  PAGE_TITLE,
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
  onManageModifiers,
}: {
  initial: DishForm
  dishId: string | null
  categories: CartaCategory[]
  onSaved: () => void
  onCancel: () => void
  onManageModifiers?: () => void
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

  const setText = (locale: TranslatedLocale, field: 'name' | 'description', value: string) =>
    set('translations', {
      ...form.translations,
      [locale]: { ...form.translations[locale], [field]: value },
    })

  const onDraftAccepted = ({ kind, locale, text }: TextDraft) => {
    if (kind === 'description') set('description', text)
    if (kind === 'translation') setText(locale as TranslatedLocale, 'description', text)
  }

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

  const categoryName = categories.find((item) => item.slug === form.category)?.name
  const title = dishId === null || form.name === '' ? 'Nuevo plato' : form.name

  return (
    <form
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-6 text-ink [font:var(--text-body)]"
    >
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <nav aria-label="Ruta" className={`${NOTE_TEXT} flex gap-2`}>
            <button type="button" onClick={onCancel} className="text-naranja-text underline">
              Carta
            </button>
            <span aria-hidden="true">/</span>
            <span>{dishId === null ? 'Nuevo plato' : 'Editar plato'}</span>
          </nav>
          <p className={EYEBROW}>Carta · {categoryName ?? 'Sin categoría'}</p>
          <h1 className={PAGE_TITLE}>{title}</h1>
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" className={BUTTON} onClick={onCancel}>
            Descartar
          </button>
          <button type="submit" className={BUTTON_PRIMARY} disabled={saving}>
            <CheckIcon />
            Guardar cambios
          </button>
        </div>
      </header>

      {failure !== null && (
        <p role="alert" className={BANNER}>
          <WarningIcon />
          {failure}
        </p>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="flex min-w-0 flex-col gap-5">
          <section className={CARD} aria-labelledby="dish-data">
            <h2 id="dish-data" className={CARD_TITLE}>
              Datos del plato
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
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
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              {TRANSLATED_LOCALES.map((locale) => (
                <label key={locale} className={FIELD}>
                  Nombre en {LOCALE_LABELS[locale].toLowerCase()}
                  <input
                    className={INPUT}
                    value={form.translations[locale].name}
                    onChange={(e) => setText(locale, 'name', e.target.value)}
                    maxLength={80}
                  />
                </label>
              ))}
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              {TRANSLATED_LOCALES.map((locale) => (
                <label key={locale} className={FIELD}>
                  Descripción en {LOCALE_LABELS[locale].toLowerCase()}
                  <textarea
                    className={`${INPUT} min-h-24 py-3`}
                    value={form.translations[locale].description}
                    onChange={(e) => setText(locale, 'description', e.target.value)}
                    maxLength={500}
                  />
                </label>
              ))}
            </div>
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
            <div className="grid gap-4 sm:grid-cols-2">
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
            </div>
          </section>

          <section className={CARD} aria-labelledby="dish-prices">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="dish-prices" className={CARD_TITLE}>
                Variantes y precios
              </h2>
              {form.variants.length < MAX_VARIANTS && (
                <button
                  type="button"
                  className={BUTTON_SMALL}
                  onClick={() => set('variants', [...form.variants, { name: '', price: '' }])}
                >
                  <PlusIcon />
                  Añadir precio
                </button>
              )}
            </div>
            <fieldset className="flex flex-col gap-2">
              <legend className={NOTE_TEXT}>Precios en euros</legend>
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
                  <select
                    className={INPUT}
                    aria-label={`IVA del precio ${index + 1}`}
                    value={row.vatRateBp ?? VAT_RATES[0]}
                    onChange={(e) =>
                      set(
                        'variants',
                        form.variants.map((item, i) =>
                          i === index ? { ...item, vatRateBp: Number(e.target.value) } : item,
                        ),
                      )
                    }
                  >
                    {VAT_RATES.map((rate) => (
                      <option key={rate} value={rate}>
                        IVA {rate / 100}%
                      </option>
                    ))}
                  </select>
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
              {errors.variants && (
                <span role="alert" className={ERROR_TEXT}>
                  {errors.variants}
                </span>
              )}
            </fieldset>
          </section>

          <section className={CARD} aria-labelledby="dish-photo">
            <h2 id="dish-photo" className={CARD_TITLE}>
              Foto
            </h2>
            <div className="flex items-center gap-4">
              <DishThumb
                photo={
                  form.photoUrl === null ? null : { url: form.photoUrl, thumb_url: form.photoUrl }
                }
                name={form.name}
                className="h-24 w-32"
              />
              <p className={NOTE_TEXT}>JPG, PNG o WebP · máx. 8 MB · mín. 1200 px</p>
            </div>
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
          </section>

          {dishId !== null && (
            <RecipeCard
              productId={dishId}
              productName={initial.name}
              variants={initial.variants.map((row) => ({ id: row.id, name: row.name }))}
            />
          )}
          {dishId !== null && <TextDraftCard productId={dishId} onAccepted={onDraftAccepted} />}
          {dishId !== null && <DishModifiersCard productId={dishId} onManage={onManageModifiers} />}
        </div>

        <section className={CARD} aria-labelledby="dish-allergens">
          <h2 id="dish-allergens" className={CARD_TITLE}>
            Alérgenos (14 UE)
          </h2>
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
          <fieldset className="border-[length:var(--line-ui)] border-ink">
            <legend className="sr-only">Alérgenos</legend>
            {EU_ALLERGENS.map((allergen) => (
              <label
                key={allergen.code}
                className={`${CHECK} border-b border-ink-muted px-3 last:border-b-0`}
              >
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
        </section>
      </div>
    </form>
  )
}
