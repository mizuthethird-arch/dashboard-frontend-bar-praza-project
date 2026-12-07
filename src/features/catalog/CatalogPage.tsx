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
import { CategoryPanel } from './CategoryPanel'
import { emptyDish, MAX_SPECIALS, type DishForm } from './dish-form'
import { emptyFilter, filterDishes, type DishFilter } from './dish-list'
import { DishFilters, DishTable } from './DishTable'
import { EyeIcon, PlusIcon, SunIcon, WarningIcon } from './icons'
import { ProductForm } from './ProductForm'
import { SoonButton } from './SoonButton'
import { TodayPanel } from './TodayPanel'
import { BANNER, BUTTON, BUTTON_PRIMARY, ERROR_TEXT, EYEBROW, NOTE_TEXT, PAGE_TITLE } from './ui'

const TAB =
  'min-h-12 px-4 [font:var(--text-price)] border-[length:var(--line-ui)] border-transparent'
const TAB_ON = `${TAB} -mb-0.5 border-ink border-b-paper-deep bg-paper-deep`
const TABS_SOON = ['Modificadores', 'Menús y combos', 'Precios por horario']

type Tab = 'dishes' | 'today'

/** The carta and the picks of Hoy en la barra, read together. */
const loadCartaScreen = async (): Promise<{ carta: Carta; picks: TodayPicks }> => ({
  carta: await loadCarta(),
  picks: await loadTodayPicks(),
})

const sorted = (categories: CartaCategory[]) => [...categories].sort((a, b) => a.sort - b.sort)
const failureText = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Algo ha fallado. Inténtalo de nuevo.'
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

/** The carta screen: tabs, the categories, the dishes with their filters and Hoy en la barra. */
export function CatalogPage() {
  const [carta, setCarta] = useState<Carta | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<{ dishId: string | null; form: DishForm } | null>(null)
  const [opening, setOpening] = useState(false)
  const [tab, setTab] = useState<Tab>('dishes')
  const [filter, setFilter] = useState<DishFilter>(emptyFilter(''))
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

  if (carta === null) {
    return (
      <p role="status" className={error === null ? NOTE_TEXT : ERROR_TEXT}>
        {error ?? 'Cargando la carta…'}
      </p>
    )
  }

  const categories = sorted(carta.categories)
  const chosen = categories.find((category) => category.slug === filter.category) ?? categories[0]
  const current = chosen?.slug ?? ''
  const shown = filterDishes(carta.items, { ...filter, category: current })
  const inCategory = carta.items.filter((dish) => dish.category === current)
  const soldOut = inCategory.filter((dish) => !dish.is_available).length
  const hidden = inCategory.filter((dish) => dish.channel_visibility.length === 0).length
  const publicDishes = carta.items.filter((dish) => dish.channel_visibility.includes('app'))

  const moveCategory = (from: number, to: number) => {
    if (from === to || to < 0 || to >= categories.length) return
    const next = [...categories]
    const moved = next.splice(from, 1)
    next.splice(to, 0, ...moved)
    void run(() => saveCategoryOrder(next))
  }

  const toggleSpecial = (id: string) => {
    setSpecials((existing) => {
      if (existing.includes(id)) return existing.filter((item) => item !== id)
      return existing.length < MAX_SPECIALS ? [...existing, id] : existing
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

  const newDish = () => setEditing({ dishId: null, form: emptyDish(current) })

  return (
    <div className="flex flex-col gap-6 text-ink [font:var(--text-body)]">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <p className={EYEBROW}>
            Carta y productos · {plural(carta.items.length, 'plato', 'platos')} en{' '}
            {plural(categories.length, 'categoría', 'categorías')}
          </p>
          <h1 className={PAGE_TITLE}>Carta</h1>
        </div>
        <div className="flex flex-wrap gap-3">
          <SoonButton label="Ver como cliente" className={BUTTON}>
            <EyeIcon />
            Ver como cliente
          </SoonButton>
          <button type="button" className={BUTTON} onClick={() => setTab('today')}>
            <SunIcon />
            Hoy en la barra
          </button>
          <button type="button" className={BUTTON_PRIMARY} onClick={newDish}>
            <PlusIcon />
            Añadir plato
          </button>
        </div>
      </header>

      <div
        role="tablist"
        aria-label="Carta"
        className="flex flex-wrap border-b-[length:var(--line-ui)] border-ink"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'dishes'}
          className={tab === 'dishes' ? TAB_ON : TAB}
          onClick={() => setTab('dishes')}
        >
          Platos
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'today'}
          className={tab === 'today' ? TAB_ON : TAB}
          onClick={() => setTab('today')}
        >
          Hoy en la barra
        </button>
        {TABS_SOON.map((label) => (
          <SoonButton key={label} label={label} className={`${TAB} text-ink-muted`}>
            {label}
          </SoonButton>
        ))}
      </div>

      {error !== null && (
        <p role="alert" className={ERROR_TEXT}>
          {error}
        </p>
      )}

      {tab === 'today' && (
        <TodayPanel
          dishes={publicDishes}
          platoId={platoId}
          specials={specials}
          note={dailyNote}
          onPlato={setPlatoId}
          onToggleSpecial={toggleSpecial}
          onSave={() => void saveDaily()}
        />
      )}

      {tab === 'dishes' && (
        <div className="flex flex-wrap items-start gap-5">
          <CategoryPanel
            categories={categories}
            selected={current}
            onSelect={(slug) => setFilter({ ...filter, category: slug })}
            onMove={moveCategory}
          />
          <div className="flex min-w-0 flex-[1_1_600px] flex-col gap-4">
            <DishFilters filter={filter} onChange={setFilter} />
            {soldOut > 0 && (
              <div className={BANNER}>
                <WarningIcon />
                {plural(soldOut, 'plato agotado', 'platos agotados')} en {chosen?.name}.
              </div>
            )}
            {opening && (
              <p role="status" className={NOTE_TEXT}>
                Cargando el plato…
              </p>
            )}
            <DishTable
              dishes={shown}
              disabled={opening}
              onEdit={openDish}
              onToggle={(dish) => void run(() => setAvailability(dish.id, !dish.is_available))}
            />
            <p className={`${NOTE_TEXT} px-3`}>
              {plural(inCategory.length, 'plato', 'platos')} en {chosen?.name} ·{' '}
              {plural(soldOut, 'agotado', 'agotados')} · {plural(hidden, 'oculto', 'ocultos')}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
