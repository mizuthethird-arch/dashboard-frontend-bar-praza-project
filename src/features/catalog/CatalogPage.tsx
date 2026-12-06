import { useEffect, useState } from 'react'
import { ApiError } from '../../shared/api/errors'
import type { AllergenCode } from './allergens'
import {
  loadCarta,
  loadTodayPicks,
  saveCategoryOrder,
  saveDailyPicks,
  setAvailability,
  type Carta,
  type CartaCategory,
  type CartaDish,
  type TodayPicks,
} from './carta-api'
import { MAX_SPECIALS, type Channel, type DishForm } from './dish-form'
import { ProductForm } from './ProductForm'
import { emptyDish } from './dish-form'

const formatEuros = (cents: number): string => (cents / 100).toFixed(2).replace('.', ',')

const channelOf = (visibility: string[]): Channel => {
  if (visibility.includes('app') && visibility.includes('bar')) return 'all'
  if (visibility.includes('app')) return 'app'
  if (visibility.includes('bar')) return 'bar'
  return 'hidden'
}

/** A dish in the form. Only a public dish is known to have its allergens saved; the others stay unknown. */
function formOf(dish: CartaDish): DishForm {
  const single = dish.prices_cents.length === 1
  return {
    category: dish.category,
    name: dish.name,
    translations: { gl: '', en: '', pt: '' },
    description: null,
    badge: dish.badge ?? '',
    variants: dish.prices_cents.map((cents, index) => ({
      name: single ? 'Única' : `Precio ${index + 1}`,
      price: formatEuros(cents),
    })),
    allergens: dish.channel_visibility.includes('app') ? (dish.allergens as AllergenCode[]) : null,
    channel: channelOf(dish.channel_visibility),
  }
}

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

  if (carta === null) return <p role="status">{error ?? 'Cargando la carta…'}</p>

  const categories = sorted(carta.categories)
  const firstCategory = categories[0]?.slug ?? ''
  const publicDishes = carta.items.filter((dish) => dish.channel_visibility.includes('app'))

  const moveCategory = (index: number, direction: -1 | 1) => {
    const next = [...categories]
    const target = index + direction
    const current = next[index]
    const other = next[target]
    if (current === undefined || other === undefined) return
    next[index] = other
    next[target] = current
    void run(() => saveCategoryOrder(next))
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
      <h1 className="[font:var(--text-heading)]">Carta y productos</h1>
      {error !== null && <p role="alert">{error}</p>}

      <section className="flex flex-col gap-3" aria-labelledby="categories-title">
        <h2 id="categories-title">Orden de las categorías</h2>
        <ul className="flex flex-col gap-2">
          {categories.map((category, index) => (
            <li key={category.id} className="flex items-center gap-3">
              <span>{category.name}</span>
              <button type="button" disabled={index === 0} onClick={() => moveCategory(index, -1)}>
                Subir {category.name}
              </button>
              <button
                type="button"
                disabled={index === categories.length - 1}
                onClick={() => moveCategory(index, 1)}
              >
                Bajar {category.name}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="dishes-title">
        <div className="flex items-center justify-between">
          <h2 id="dishes-title">Platos</h2>
          <button
            type="button"
            onClick={() => setEditing({ dishId: null, form: emptyDish(firstCategory) })}
          >
            Nuevo plato
          </button>
        </div>
        <ul className="flex flex-col gap-2">
          {carta.items.map((dish) => (
            <li key={dish.id} className="flex flex-wrap items-center gap-3">
              <span>{dish.name}</span>
              <span>{dish.prices_cents.map(formatEuros).join(' / ')} €</span>
              <button
                type="button"
                aria-pressed={dish.is_available}
                onClick={() => void run(() => setAvailability(dish.id, !dish.is_available))}
              >
                Disponible
              </button>
              <button
                type="button"
                onClick={() => setEditing({ dishId: dish.id, form: formOf(dish) })}
              >
                Editar {dish.name}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="daily-title">
        <h2 id="daily-title">Hoy en la barra</h2>
        <label className="flex flex-col gap-1">
          Plato del día
          <select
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
          <legend>Temporada y de la casa (hasta {MAX_SPECIALS})</legend>
          {publicDishes.map((dish) => (
            <label key={dish.id} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={specials.includes(dish.id)}
                onChange={() => toggleSpecial(dish.id)}
              />
              {dish.name}
            </label>
          ))}
        </fieldset>
        <button type="button" onClick={() => void saveDaily()}>
          Guardar Hoy en la barra
        </button>
        {dailyNote !== null && <p role="status">{dailyNote}</p>}
      </section>
    </div>
  )
}
