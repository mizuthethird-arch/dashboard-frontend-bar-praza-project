import { useState } from 'react'
import type { ApiError } from '../../../shared/api/errors'
import { Block, BlockFailure, Skeleton } from '../blocks'
import { INPUT, LABEL, PRIMARY, SECONDARY } from '../hours/parts'
import { useResource } from '../use-resource'
import { KIND_LABELS, KIND_TAGS, whenText } from './movement-text'
import { loadMovements, type MovementKind, type StockMovement } from './movements-api'
import { CELL, FORBIDDEN, HEAD } from './parts'
import { quantityText } from './quantity'
import type { StockItem } from './stock-api'
import { phoneCards } from '../phone-cards'

const HEADINGS = ['Hora', 'Artículo', 'Tipo', 'Cantidad', 'Queda', 'Motivo / origen', 'Quién']

/** +2 kg or −0,5 l. */
function changeText(movement: StockMovement, item: StockItem | undefined): string {
  const sign = movement.delta_milli < 0 ? '−' : '+'
  return `${sign}${quantityText(Math.abs(movement.delta_milli), item?.unit ?? 'unit')}`
}

function MovementRow({ movement, item }: { movement: StockMovement; item: StockItem | undefined }) {
  const when = whenText(movement.created_at)
  return (
    <tr>
      <td className={`${CELL} tabular-nums`}>
        {when.hour}
        <span className="block [font:var(--text-small)] text-ink-muted">{when.day}</span>
      </td>
      <td className={`${CELL} font-bold`}>{item?.name ?? '—'}</td>
      <td className={CELL}>
        <span
          className={`inline-block rounded-full border-2 border-ink px-2 py-1 [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase ${KIND_TAGS[movement.kind]}`}
        >
          {KIND_LABELS[movement.kind]}
        </span>
      </td>
      <td className={`${CELL} text-right font-bold tabular-nums`}>{changeText(movement, item)}</td>
      <td className={`${CELL} text-right tabular-nums`}>
        {quantityText(movement.on_hand_after_milli, item?.unit ?? 'unit')}
      </td>
      <td className={CELL}>{movement.note ?? '—'}</td>
      <td className={CELL}>{movement.staff_name}</td>
    </tr>
  )
}

/** "Movimientos": the history of entradas, mermas and recuentos, filtered by item, kind and days. */
export function MovementsTab({
  items,
  version,
  onNew,
}: {
  items: StockItem[]
  version: number
  onNew: (() => void) | null
}) {
  const [itemId, setItemId] = useState('')
  const [kind, setKind] = useState<MovementKind | ''>('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [more, setMore] = useState<StockMovement[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [moreError, setMoreError] = useState<ApiError | null>(null)
  const filter = {
    ...(itemId && { stockItemId: itemId }),
    ...(kind && { kind }),
    ...(from && { from }),
    ...(to && { to }),
  }
  const page = useResource(
    async () => {
      const first = await loadMovements(filter)
      setMore([])
      setCursor(first.next_cursor)
      return first.movements
    },
    `${itemId}|${kind}|${from}|${to}|${String(version)}`,
  )
  const byId = new Map(items.map((item) => [item.id, item]))
  const rows = [...(page.data ?? []), ...more]

  const loadMore = async () => {
    try {
      const next = await loadMovements(filter, cursor ?? undefined)
      setMore((shown) => [...shown, ...next.movements])
      setCursor(next.next_cursor)
      setMoreError(null)
    } catch (error) {
      setMoreError(error as ApiError)
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-end gap-4">
        <label className={`${LABEL} min-w-40`}>
          Artículo
          <select value={itemId} onChange={(e) => setItemId(e.target.value)} className={INPUT}>
            <option value="">Todos</option>
            {items.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className={`${LABEL} min-w-40`}>
          Tipo
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as MovementKind | '')}
            className={INPUT}
          >
            <option value="">Todos</option>
            {(Object.keys(KIND_LABELS) as MovementKind[]).map((value) => (
              <option key={value} value={value}>
                {KIND_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
        <label className={`${LABEL} min-w-40`}>
          Desde
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className={INPUT}
          />
        </label>
        <label className={`${LABEL} min-w-40`}>
          Hasta
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={INPUT} />
        </label>
        {onNew && (
          <button type="button" onClick={onNew} className={PRIMARY}>
            Nuevo movimiento
          </button>
        )}
      </div>
      <Block id="movimientos" title="Movimientos" busy={page.loading}>
        {page.data ? (
          rows.length === 0 ? (
            <p className="font-bold">Todavía no hay movimientos.</p>
          ) : (
            <div className="flex flex-col items-start gap-3">
              <div
                role="region"
                aria-label="Tabla de movimientos"
                tabIndex={0}
                className="w-full overflow-x-auto border-2 border-ink"
              >
                <table
                  {...phoneCards(HEADINGS)}
                  className="w-full min-w-[48rem] border-collapse [font:var(--text-small)]"
                >
                  <thead>
                    <tr>
                      {HEADINGS.map((heading) => (
                        <th key={heading} scope="col" className={HEAD}>
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((movement) => (
                      <MovementRow
                        key={movement.id}
                        movement={movement}
                        item={byId.get(movement.stock_item_id)}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
              {moreError && (
                <p role="alert" className="[font:var(--text-small)] text-vino">
                  {moreError.message}
                </p>
              )}
              {cursor !== null && (
                <button type="button" onClick={() => void loadMore()} className={SECONDARY}>
                  Ver más
                </button>
              )}
            </div>
          )
        ) : page.error ? (
          <BlockFailure error={page.error} forbidden={FORBIDDEN} onRetry={page.reload} />
        ) : (
          <Skeleton lines={4} />
        )}
      </Block>
    </>
  )
}
