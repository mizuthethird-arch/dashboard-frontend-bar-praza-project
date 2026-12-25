import { useState, type KeyboardEvent } from 'react'
import type { CartaCategory } from './carta-api'
import { GripIcon, PencilIcon, PlusIcon } from './icons'
import { SoonButton } from './SoonButton'
import { BUTTON_SMALL, CARD_TITLE, NOTE_TEXT } from './ui'

/**
 * The categories of the carta: pick one to see its dishes, drag one (or press Alt with the arrow keys
 * on its handle) to change its place.
 */
export function CategoryPanel({
  categories,
  selected,
  onSelect,
  onMove,
}: {
  categories: CartaCategory[]
  selected: string
  onSelect: (slug: string) => void
  onMove: (from: number, to: number) => void
}) {
  const [dragged, setDragged] = useState<number | null>(null)

  const drop = (to: number) => {
    if (dragged !== null) onMove(dragged, to)
    setDragged(null)
  }

  const onHandleKey = (event: KeyboardEvent, index: number) => {
    if (!event.altKey) return
    if (event.key === 'ArrowUp') onMove(index, index - 1)
    if (event.key === 'ArrowDown') onMove(index, index + 1)
  }

  return (
    <section
      aria-labelledby="categories-title"
      className="flex w-full flex-none flex-col self-start border-[length:var(--line-ui)] border-ink bg-paper-deep lg:w-[260px]"
    >
      <div className="flex items-center justify-between border-b-[length:var(--line-ui)] border-ink px-3 py-3.5">
        <h2 id="categories-title" className={CARD_TITLE}>
          Categorías
        </h2>
        <SoonButton label="Nueva categoría" className={BUTTON_SMALL}>
          <PlusIcon />
          Nueva
        </SoonButton>
      </div>
      <ul>
        {categories.map((category, index) => (
          <li
            key={category.id}
            draggable
            onDragStart={() => setDragged(index)}
            onDragOver={(event) => event.preventDefault()}
            onDrop={() => drop(index)}
            onDragEnd={() => setDragged(null)}
            aria-current={category.slug === selected ? 'true' : undefined}
            className={`flex items-center gap-2 border-b border-ink-muted px-3 py-2 ${
              category.slug === selected ? 'outline-3 -outline-offset-3 outline-naranja' : ''
            }`}
          >
            <span
              role="button"
              tabIndex={0}
              aria-label={`Arrastrar para reordenar ${category.name}`}
              onKeyDown={(event) => onHandleKey(event, index)}
              className="cursor-grab text-ink-muted"
            >
              <GripIcon />
            </span>
            <button
              type="button"
              aria-pressed={category.slug === selected}
              onClick={() => onSelect(category.slug)}
              className="mr-auto min-h-9 text-left max-md:min-h-11 [font:var(--text-price)]"
            >
              {category.name}
            </button>
            <span className={`${NOTE_TEXT} tabular-nums`}>{category.count}</span>
            <SoonButton
              label={`Editar categoría ${category.name}`}
              className={`${BUTTON_SMALL} size-9 max-md:size-11 !px-0`}
            >
              <PencilIcon size={18} />
            </SoonButton>
          </li>
        ))}
      </ul>
      <p className={`${NOTE_TEXT} px-3 py-2.5`}>
        Arrastra o usa Alt+↑/↓ para cambiar el orden en la carta.
      </p>
    </section>
  )
}
