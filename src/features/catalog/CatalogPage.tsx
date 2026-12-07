import { useEffect, useState } from 'react'
import { ApiError } from '../../shared/api/errors'
import {
  loadCarta,
  loadDishForm,
  loadTodayPicks,
  saveCategoryOrder,
  saveDailyPicks,
  setAvailability,
  type Carta,
  type CartaCategory,
  type TodayPicks,
} from './carta-api'
import { emptyDish, formatEuros, MAX_SPECIALS, type DishForm } from './dish-form'
import { ProductForm } from './ProductForm'
import {
  BUTTON,
  BUTTON_PRIMARY,
  BUTTON_SMALL,
  BUTTON_TOGGLE,
  CARD,
  CARD_TITLE,
  CHECK,
  ERROR_TEXT,
  FIELD,
  INPUT,
  NOTE_TEXT,
  PAGE_TITLE,
} from './ui'

/** The carta and the picks of Hoy en la barra, read together. */
const loadCartaScreen = async (): Promise<{ carta: Carta; picks: TodayPicks }> => ({
  carta: await loadCarta(),
  picks: await loadTodayPicks(),
})

const sorted = (categories: CartaCategory[]) => [...categories].sort((a, b) => a.sort - b.sort)
const failureText = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Algo ha fallado. Inténtalo de nuevo.'

/** The carta screen: the order of the categories, each dish's availability, the form of a dish and Hoy en la barra. */
export function CatalogPage() {
  const [carta, setCarta] = useState<Carta | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<{ dishId: string | null; form: DishForm } | null>(null)
  const [opening, setOpening] = useState(false)
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [specials, setSpecials] = useState<string[]>([])
  const [platoId, setPlatoId] = useState<string | null>(null)
  const [dailyNote, setDailyNote] = useState<string | null>(null)

  const showLoaded = ({ carta: loaded, picks }: { carta: Carta; picks: TodayPicks }) => {
    setCarta(loaded)
    setPlatoId(picks.plato_del_dia?.id ?? null)
    setSpecials(picks.specials.map((item) => item.id))
    setError(null)
  }

  const showFailure = (caught: unknown) => setError(failureText(caught))

  const reload = () => loadCartaScreen().then(showLoaded, showFailure)

  useEffect(() => {
    loadCartaScreen().then(showLoaded, showFailure)
  }, [])

  const run = (action: () => Promise<unknown>) => action().then(reload, showFailure)

  const openDish = (dishId: string) => {
    setOpening(true)
    loadDishForm(dishId).then(
      (form) => {
        setOpening(false)
        setEditing({ dishId, form })
      },
      (caught: unknown) => {
        setOpening(false)
        showFailure(caught)
      },
    )
  }

  if (editing !== null && carta !== null) {
    return (
      <ProductForm
        initial={editing.form}
        dishId={editing.dishId}
        categories={sorted(carta.categories)}
        onSaved={() => {
          setEditing(null)
          void reload()
        }}
        onCancel={() => setEditing(null)}
      />
    )
  }

  if (carta === null)
    return (
      <p role="status" className={error === null ? NOTE_TEXT : ERROR_TEXT}>
        {error ?? 'Cargando la carta…'}
      </p>
    )

  const categories = sorted(carta.categories)
  const firstCategory = categories[0]?.slug ?? ''
  const publicDishes = carta.items.filter((dish) => dish.channel_visibility.includes('app'))

  const moveCategory = (from: number, to: number) => {
    if (from === to || to < 0 || to >= categories.length) return
    const next = [...categories]
    const moved = next.splice(from, 1)
    next.splice(to, 0, ...moved)
    void run(() => saveCategoryOrder(next))
  }

  const dropCategory = (to: number) => {
    if (draggedIndex !== null) moveCategory(draggedIndex, to)
    setDraggedIndex(null)
  }

  const toggleSpecial = (id: string) => {
    setSpecials((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id)
      return current.length < MAX_SPECIALS ? [...current, id] : current
    })
  }

  const saveDaily = async () => {
    setDailyNote(null)
    try {
      await saveDailyPicks(platoId, specials)
      setDailyNote('Hoy en la barra guardado.')
    } catch (caught) {
      setDailyNote(failureText(caught))
    }
  }

  return (
    <div className="flex flex-col gap-8 [font:var(--text-body)]">
      <h1 className={PAGE_TITLE}>Carta y productos</h1>
      {error !== null && (
        <p role="alert" className={ERROR_TEXT}>
          {error}
        </p>
      )}

      <section className={CARD} aria-labelledby="categories-title">
        <h2 id="categories-title" className={CARD_TITLE}>
          Orden de las categorías
        </h2>
        <p className={NOTE_TEXT}>
          Arrastra una categoría para cambiar su lugar, o usa los botones Subir y Bajar.
        </p>
        <ul className="flex flex-col gap-2">
          {categories.map((category, index) => (
            <li
              key={category.id}
              draggable
              onDragStart={() => setDraggedIndex(index)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => dropCategory(index)}
              onDragEnd={() => setDraggedIndex(null)}
              className="flex flex-wrap items-center gap-3 border-[length:var(--line-hair)] border-ink bg-paper px-3 py-2"
            >
              <span className="mr-auto [font:var(--text-price)]">{category.name}</span>
              <button
                type="button"
                className={BUTTON_SMALL}
                disabled={index === 0}
                onClick={() => moveCategory(index, index - 1)}
              >
                Subir {category.name}
              </button>
              <button
                type="button"
                className={BUTTON_SMALL}
                disabled={index === categories.length - 1}
                onClick={() => moveCategory(index, index + 1)}
              >
                Bajar {category.name}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className={CARD} aria-labelledby="dishes-title">
        <div className="flex items-center justify-between">
          <h2 id="dishes-title" className={CARD_TITLE}>
            Platos
          </h2>
          <button
            type="button"
            className={BUTTON_PRIMARY}
            onClick={() => setEditing({ dishId: null, form: emptyDish(firstCategory) })}
          >
            Nuevo plato
          </button>
        </div>
        {opening && (
          <p role="status" className={NOTE_TEXT}>
            Cargando el plato…
          </p>
        )}
        <ul className="flex flex-col gap-2">
          {carta.items.map((dish) => (
            <li
              key={dish.id}
              className="flex flex-wrap items-center gap-3 border-[length:var(--line-hair)] border-ink bg-paper px-3 py-2"
            >
              <span className="mr-auto [font:var(--text-price)]">{dish.name}</span>
              <span className="text-naranja-text [font:var(--text-price)]">
                {dish.prices_cents.map(formatEuros).join(' / ')} €
              </span>
              <button
                type="button"
                className={BUTTON_TOGGLE}
                aria-pressed={dish.is_available}
                onClick={() => void run(() => setAvailability(dish.id, !dish.is_available))}
              >
                Disponible
              </button>
              <button
                type="button"
                className={BUTTON_SMALL}
                disabled={opening}
                onClick={() => openDish(dish.id)}
              >
                Editar {dish.name}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className={CARD} aria-labelledby="daily-title">
        <h2 id="daily-title" className={CARD_TITLE}>
          Hoy en la barra
        </h2>
        <label className={FIELD}>
          Plato del día
          <select
            className={INPUT}
            value={platoId ?? ''}
            onChange={(e) => setPlatoId(e.target.value === '' ? null : e.target.value)}
          >
            <option value="">Ninguno</option>
            {publicDishes.map((dish) => (
              <option key={dish.id} value={dish.id}>
                {dish.name}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="flex flex-col gap-1">
          <legend className={FIELD}>Temporada y de la casa (hasta {MAX_SPECIALS})</legend>
          {publicDishes.map((dish) => (
            <label key={dish.id} className={CHECK}>
              <input
                type="checkbox"
                className="size-5 accent-olive"
                checked={specials.includes(dish.id)}
                onChange={() => toggleSpecial(dish.id)}
              />
              {dish.name}
            </label>
          ))}
        </fieldset>
        <button type="button" className={`${BUTTON} self-start`} onClick={() => void saveDaily()}>
          Guardar Hoy en la barra
        </button>
        {dailyNote !== null && (
          <p role="status" className={NOTE_TEXT}>
            {dailyNote}
          </p>
        )}
      </section>
    </div>
  )
}
