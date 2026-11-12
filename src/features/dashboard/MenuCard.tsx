import { useId } from 'react'
import type { Category, Product } from './api/contracts'
import type { ApiError } from './api/client'
import { Block, BlockFailure, Inactive, Skeleton } from './blocks'
import { allergenText, priceText } from './format'

/**
 * The carta: a category picker and each dish with its prices, allergens and the Disponible box.
 * A box is changed on screen at once and put back if the change cannot be saved.
 */
export function MenuCard({
  categories,
  category,
  items,
  limit,
  error,
  loading,
  canSoldout,
  isAvailable,
  busy,
  onCategory,
  onToggle,
  onRetry,
}: {
  categories: Category[] | undefined
  category: string
  items: Product[] | undefined
  limit?: number
  error: ApiError | undefined
  loading: boolean
  canSoldout: boolean
  isAvailable: (product: Product) => boolean
  busy: (product: Product) => boolean
  onCategory: (slug: string) => void
  onToggle: (product: Product) => void
  onRetry: () => void
}) {
  const shown = items && limit !== undefined ? items.slice(0, limit) : items
  const selectId = useId()
  return (
    <Block
      id="carta"
      title="Carta"
      busy={loading}
      action={
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 [font:var(--text-small)]">
            <label htmlFor={selectId}>Categoría</label>
            <select
              id={selectId}
              value={category}
              onChange={(event) => onCategory(event.target.value)}
              className="min-h-[var(--control-min-height)] border-[length:var(--line-hair)] border-ink bg-paper px-3 [font:var(--text-body)] text-ink"
            >
              {(categories ?? []).map((item) => (
                <option key={item.slug} value={item.slug}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
          <Inactive
            label="Añadir plato"
            className="border-[length:var(--line-hair)] border-ink bg-naranja px-4 py-2 [font:var(--text-price)] text-on-naranja"
          />
        </div>
      }
    >
      {!items && error && (
        <BlockFailure
          error={error}
          forbidden="No tienes permiso para ver la carta."
          onRetry={onRetry}
        />
      )}
      {!items && !error && <Skeleton lines={5} />}
      {shown && shown.length === 0 && (
        <p className="[font:var(--text-body)]">No hay platos en esta categoría</p>
      )}
      {shown && shown.length > 0 && (
        <ul aria-label="Platos" className="flex flex-col">
          {shown.map((product) => {
            const available = isAvailable(product)
            return (
              <li
                key={product.id}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-ink py-3"
              >
                <div className="flex min-w-0 flex-col">
                  <span className="[font:var(--text-price)]">{product.name}</span>
                  <span className="[font:var(--text-small)] text-ink-muted">
                    {allergenText(product.allergens)}
                  </span>
                </div>
                <span className="[font:var(--text-body)]">{priceText(product.pricesCents)}</span>
                <label className="flex items-center gap-2 [font:var(--text-small)]">
                  <input
                    type="checkbox"
                    aria-label={`Disponible: ${product.name}`}
                    checked={available}
                    disabled={!canSoldout || busy(product)}
                    onChange={() => onToggle(product)}
                    className="size-6 accent-olive"
                  />
                  {!available && (
                    <span className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] text-vino uppercase">
                      AGOTADO
                    </span>
                  )}
                </label>
              </li>
            )
          })}
        </ul>
      )}
    </Block>
  )
}
