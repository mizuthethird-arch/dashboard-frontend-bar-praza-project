import type { ConsoleBoard as Board, ConsoleCard } from '../../../shared/api/console'
import { OrderCard } from './OrderCard'

const COLUMNS = [
  { key: 'new', title: 'Nuevos', badge: 'bg-naranja text-on-naranja border-ink' },
  { key: 'preparing', title: 'Preparando', badge: 'border-ink' },
  { key: 'ready', title: 'Listos', badge: 'border-ink' },
] as const

/** The three console columns, each with its count and cards, oldest first. */
export function ConsoleBoard({
  board,
  movingIds,
  canMove,
  canCharge,
  onMove,
  onCharge,
}: {
  board: Board
  movingIds: string[]
  canMove: boolean
  canCharge: boolean
  onMove: (card: ConsoleCard) => void
  onCharge: (card: ConsoleCard) => void
}) {
  return (
    <div className="grid flex-1 gap-4 p-4 md:grid-cols-3">
      {COLUMNS.map((column) => (
        <section key={column.key} aria-label={column.title} className="flex min-w-0 flex-col gap-3">
          <h2 className="flex items-center justify-between border-b-[length:var(--line-bold)] border-ink pb-2 [font:var(--text-band-label)] uppercase">
            {column.title}
            <span
              className={`grid size-10 place-items-center rounded-full border-[length:var(--line-ui)] [font:var(--text-subheading)] ${column.badge}`}
            >
              {board[column.key].length}
            </span>
          </h2>
          {board[column.key].map((card) => (
            <OrderCard
              key={card.id}
              card={card}
              moving={movingIds.includes(card.id)}
              canMove={canMove}
              canCharge={canCharge}
              onMove={onMove}
              onCharge={onCharge}
            />
          ))}
        </section>
      ))}
    </div>
  )
}
