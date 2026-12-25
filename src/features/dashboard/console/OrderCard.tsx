import { ModifierNames } from '../../../shared/ModifierNames'
import type { ConsoleCard } from '../../../shared/api/console'
import { channelLabel, nextMove, orderNumber, pickupText } from './console-board'

const CHIP =
  'inline-flex items-center rounded-full border-[length:var(--line-ui)] px-3 py-1 [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase'

const BUTTONS = {
  new: 'bg-naranja text-on-naranja border-ink shadow-block',
  preparing: 'bg-paper-deep text-ink border-ink',
  ready: 'bg-paper text-ink border-ink',
}

/**
 * One order on the console: number, channel, minutes waiting, name and pickup time, lines and the
 * one-tap move. A late order gets a thick wine border and the word "Retrasado", never only color.
 * The second tap of a double tap is ignored, because the next order may already be in that place.
 */
export function OrderCard({
  card,
  moving,
  canMove,
  canCharge,
  onMove,
  onCharge,
}: {
  card: ConsoleCard
  moving: boolean
  canMove: boolean
  canCharge: boolean
  onMove: (card: ConsoleCard) => void
  onCharge: (card: ConsoleCard) => void
}) {
  const number = orderNumber(card.number)
  const move = nextMove(card.status)
  const border = card.late
    ? 'border-[length:var(--line-bold)] border-vino'
    : 'border-[length:var(--line-ui)] border-ink'

  return (
    <article
      aria-label={`Pedido ${number}`}
      className={`flex flex-col gap-3 bg-paper p-4 ${border}`}
    >
      <header className="flex items-center gap-3">
        <span className="[font:var(--text-display-m)]">{number}</span>
        <span className={`${CHIP} border-ink`}>
          {card.table_label ? `Mesa ${card.table_label}` : channelLabel(card.channel)}
        </span>
        <span
          className={`ml-auto [font:var(--text-subheading)] tabular-nums ${card.late ? 'text-vino' : ''}`}
        >
          {card.minutes_waiting} min
        </span>
      </header>
      <p className="[font:var(--text-body)]">
        <span className="font-bold">{card.customer_name ?? 'Sin nombre'}</span>{' '}
        <span className="text-naranja-text">{pickupText(card)}</span>
      </p>
      {card.late && (
        <span className={`${CHIP} self-start border-vino bg-vino text-paper`}>Retrasado</span>
      )}
      {card.lines.length > 0 && (
        <ul className="flex flex-col gap-1 [font:var(--text-subheading)]">
          {card.lines.map((line, index) => (
            <li key={index}>
              <span className="font-bold tabular-nums">{line.qty}×</span> <span>{line.name}</span>
              <ModifierNames modifiers={line.modifiers} />
              {line.note && (
                <p className="mt-1 border-[length:var(--line-hair)] border-dashed border-ink px-3 py-2 [font:var(--text-small)]">
                  {line.note}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      {canCharge && (
        <button
          type="button"
          aria-label={`Cobrar ${number}`}
          onClick={() => onCharge(card)}
          className="min-h-14 w-full border-[length:var(--line-ui)] border-ink bg-paper px-4 [font:var(--text-subheading)] disabled:opacity-40"
        >
          Cobrar
        </button>
      )}
      {canMove && (
        <button
          type="button"
          aria-label={`${move.label} ${number}`}
          disabled={moving}
          onClick={(click) => click.detail < 2 && onMove(card)}
          className={`min-h-14 w-full border-[length:var(--line-ui)] px-4 [font:var(--text-subheading)] disabled:opacity-40 ${BUTTONS[card.status]}`}
        >
          {move.label}
        </button>
      )}
    </article>
  )
}
