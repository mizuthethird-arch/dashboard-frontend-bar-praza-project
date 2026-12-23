import { useId } from 'react'
import { EU_ALLERGENS } from './allergens'
import type { CartaDish } from './carta-api'
import {
  allergenText,
  priceText,
  VISIBILITY_TEXT,
  visibilityOf,
  type DishFilter,
} from './dish-list'
import { DishThumb } from './DishThumb'
import { EyeIcon, EyeOffIcon, PencilIcon, SearchIcon, WarningIcon } from './icons'
import { BUTTON_SMALL, CHECK, FIELD, INPUT, LINK, NOTE_TEXT, SWITCH, TAG } from './ui'

export const HEADER =
  'border-b-[length:var(--line-ui)] border-ink bg-paper-deep px-2 py-2.5 text-left text-ink-muted [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase whitespace-nowrap'
export const CELL = 'border-b border-ink-muted px-2 py-3 align-middle [font:var(--text-small)]'

/** The search and the three selectors above the dishes. */
export function DishFilters({
  filter,
  onChange,
}: {
  filter: DishFilter
  onChange: (next: DishFilter) => void
}) {
  const ids = { availability: useId(), visibility: useId(), allergen: useId() }
  const set = <K extends keyof DishFilter>(key: K, value: DishFilter[K]) =>
    onChange({ ...filter, [key]: value })

  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="relative min-w-[220px] flex-[1_1_280px]">
        <span className="pointer-events-none absolute top-3 left-3 text-ink-muted">
          <SearchIcon />
        </span>
        <input
          type="search"
          aria-label="Buscar plato"
          placeholder="Buscar plato"
          value={filter.query}
          onChange={(event) => set('query', event.target.value)}
          className={`${INPUT} pl-11`}
        />
      </div>
      <div className={FIELD}>
        <label htmlFor={ids.availability}>Disponibilidad</label>
        <select
          id={ids.availability}
          className={INPUT}
          value={filter.availability}
          onChange={(event) =>
            set('availability', event.target.value as DishFilter['availability'])
          }
        >
          <option value="all">Todos</option>
          <option value="available">Disponibles</option>
          <option value="soldout">Agotados</option>
        </select>
      </div>
      <div className={FIELD}>
        <label htmlFor={ids.visibility}>Visible en</label>
        <select
          id={ids.visibility}
          className={INPUT}
          value={filter.visibility}
          onChange={(event) => set('visibility', event.target.value as DishFilter['visibility'])}
        >
          <option value="all">Todos los canales</option>
          <option value="app">{VISIBILITY_TEXT.app}</option>
          <option value="bar">{VISIBILITY_TEXT.bar}</option>
          <option value="hidden">{VISIBILITY_TEXT.hidden}</option>
        </select>
      </div>
      <div className={FIELD}>
        <label htmlFor={ids.allergen}>Alérgeno</label>
        <select
          id={ids.allergen}
          className={INPUT}
          value={filter.allergen}
          onChange={(event) => set('allergen', event.target.value)}
        >
          <option value="">Cualquiera</option>
          {EU_ALLERGENS.map((item) => (
            <option key={item.code} value={item.code}>
              Sin {item.label.toLowerCase()}
            </option>
          ))}
        </select>
      </div>
      <label className={CHECK}>
        <input type="checkbox" disabled className="size-5 accent-olive" />
        Ver archivados
      </label>
    </div>
  )
}

/** The dishes of one category as the design's table: name, prices, allergens, badge, channels and the switch. */
export function DishTable({
  dishes,
  disabled,
  onEdit,
  onToggle,
}: {
  dishes: CartaDish[]
  disabled: boolean
  onEdit: (id: string) => void
  onToggle: (dish: CartaDish) => void
}) {
  return (
    <div className="relative overflow-x-auto border-[length:var(--line-ui)] border-ink">
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th scope="col" className={HEADER}>
              Plato
            </th>
            <th scope="col" className={HEADER}>
              Variantes y precios
            </th>
            <th scope="col" className={HEADER}>
              Alérgenos
            </th>
            <th scope="col" className={HEADER}>
              Distintivo
            </th>
            <th scope="col" className={HEADER}>
              Visible en
            </th>
            <th scope="col" className={HEADER}>
              Disponible
            </th>
            <th scope="col" className={HEADER}>
              <span className="sr-only">Acciones</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {dishes.map((dish) => {
            const visibility = visibilityOf(dish)
            return (
              <tr key={dish.id} className={dish.is_available ? '' : 'bg-naranja/25'}>
                <td className={CELL}>
                  <div className="flex items-center gap-2.5">
                    <DishThumb photo={dish.photo} name={dish.name} className="h-[42px] w-14" />
                    <div className="flex flex-col items-start gap-1">
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => onEdit(dish.id)}
                        className={LINK}
                      >
                        {dish.name}
                      </button>
                      {!dish.allergens_confirmed && (
                        <span className={TAG}>
                          <WarningIcon />
                          Alérgenos sin confirmar
                        </span>
                      )}
                    </div>
                  </div>
                </td>
                <td className={CELL}>{priceText(dish)}</td>
                <td className={`${CELL} text-ink-muted`}>{allergenText(dish) || '—'}</td>
                <td className={CELL}>
                  {dish.badge ? <span className={TAG}>{dish.badge}</span> : '—'}
                </td>
                <td className={CELL}>
                  {visibility === 'hidden' ? (
                    <span className={TAG}>
                      <EyeOffIcon size={16} />
                      Oculto
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5">
                      <EyeIcon size={16} />
                      {VISIBILITY_TEXT[visibility]}
                    </span>
                  )}
                </td>
                <td className={CELL}>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={dish.is_available}
                      aria-label={`Disponible: ${dish.name}`}
                      onClick={() => onToggle(dish)}
                      className={SWITCH}
                    />
                    <span className="hidden 2xl:inline">
                      {dish.is_available ? 'Disponible' : 'Agotado'}
                    </span>
                  </div>
                </td>
                <td className={CELL}>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={`Editar ${dish.name}`}
                      disabled={disabled}
                      onClick={() => onEdit(dish.id)}
                      className={`${BUTTON_SMALL} size-9 !px-0`}
                    >
                      <PencilIcon size={18} />
                    </button>
                  </div>
                </td>
              </tr>
            )
          })}
          {dishes.length === 0 && (
            <tr>
              <td colSpan={7} className={`${CELL} ${NOTE_TEXT}`}>
                No hay platos con estos filtros.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}
