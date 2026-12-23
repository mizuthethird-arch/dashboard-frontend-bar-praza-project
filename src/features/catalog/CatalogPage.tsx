import { useEffect, useState } from 'react'
import { ApiError } from '../../shared/api/errors'
import {
  loadCarta,
  loadDishForm,
  loadDailyPicks,
  saveCategoryOrder,
  saveDailyPicks,
  setAvailability,
  type Carta,
  type CartaCategory,
  type DailyKind,
  type DailyPick,
} from './carta-api'
import { BundlesTab } from './BundlesTab'
import { CategoryPanel } from './CategoryPanel'
import { emptyDish, MAX_PER_KIND, type DishForm } from './dish-form'
import { emptyFilter, filterDishes, type DishFilter } from './dish-list'
import { DishFilters, DishTable } from './DishTable'
import { EyeIcon, PlusIcon, SunIcon, WarningIcon } from './icons'
import { ModifiersTab } from './ModifiersTab'
import { PriceRulesTab } from './PriceRulesTab'
import { ProductForm } from './ProductForm'
import { SoonButton } from './SoonButton'
import { TodayPanel } from './TodayPanel'
import { BANNER, BUTTON, BUTTON_PRIMARY, ERROR_TEXT, EYEBROW, NOTE_TEXT, PAGE_TITLE } from './ui'

const TAB =
  'min-h-12 px-4 [font:var(--text-price)] border-[length:var(--line-ui)] border-transparent'
const TAB_ON = `${TAB} -mb-0.5 border-ink border-b-paper-deep bg-paper-deep`
const TABS = [
  { id: 'dishes', label: 'Platos' },
  { id: 'today', label: 'Hoy en la barra' },
  { id: 'modifiers', label: 'Modificadores' },
  { id: 'bundles', label: 'Menús y combos' },
  { id: 'price-rules', label: 'Precios por horario' },
] as const

type Tab = (typeof TABS)[number]['id']

/** The carta and the picks of Hoy en la barra for one day, read together. */
const loadCartaScreen = async (date: string): Promise<{ carta: Carta; picks: DailyPick[] }> => ({
  carta: await loadCarta(),
  picks: await loadDailyPicks(date),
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
  const [date, setDate] = useState('')
  const [picks, setPicks] = useState<DailyPick[]>([])
  const [dailyNote, setDailyNote] = useState<string | null>(null)

  const showLoaded = ({
    carta: loaded,
    picks: loadedPicks,
  }: {
    carta: Carta
    picks: DailyPick[]
  }) => {
    setCarta(loaded)
    setPicks(loadedPicks)
    setError(null)
  }

  const showFailure = (caught: unknown) => setError(failureText(caught))

  const reload = () => loadCartaScreen(date).then(showLoaded, showFailure)

  useEffect(() => {
    loadCartaScreen('').then(showLoaded, showFailure)
  }, [])

  const changeDate = (next: string) => {
    setDate(next)
    setDailyNote(null)
    loadDailyPicks(next).then(setPicks, showFailure)
  }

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
        onManageModifiers={() => {
          setEditing(null)
          setTab('modifiers')
        }}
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

  const setPlato = (id: string | null) => {
    const others = picks.filter((pick) => pick.kind !== 'plato_del_dia')
    setPicks(
      id === null ? others : [{ kind: 'plato_del_dia', product_id: id, note: '' }, ...others],
    )
  }

  const toggleDish = (kind: DailyKind, id: string) => {
    const isPicked = (pick: DailyPick) => pick.kind === kind && pick.product_id === id
    if (picks.some(isPicked)) return setPicks(picks.filter((pick) => !isPicked(pick)))
    if (picks.filter((pick) => pick.kind === kind).length >= MAX_PER_KIND) return
    setPicks([...picks, { kind, product_id: id, note: '' }])
  }

  const setPickNote = (kind: DailyKind, id: string, note: string) =>
    setPicks(
      picks.map((pick) =>
        pick.kind === kind && pick.product_id === id ? { ...pick, note } : pick,
      ),
    )

  const saveDaily = async () => {
    setDailyNote(null)
    try {
      await saveDailyPicks(date, picks)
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
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? TAB_ON : TAB}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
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
          date={date}
          picks={picks}
          note={dailyNote}
          onDate={changeDate}
          onPlato={setPlato}
          onToggle={toggleDish}
          onNote={setPickNote}
          onSave={() => void saveDaily()}
        />
      )}

      {tab === 'modifiers' && <ModifiersTab dishes={carta.items} />}
      {tab === 'bundles' && <BundlesTab />}
      {tab === 'price-rules' && <PriceRulesTab categories={categories} />}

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
