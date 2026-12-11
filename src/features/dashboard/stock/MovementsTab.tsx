import { useState } from 'react'
import type { ApiError } from '../../../shared/api/errors'
import { Block, BlockFailure, Skeleton } from '../blocks'
import { INPUT, LABEL, SECONDARY } from '../hours/parts'
import { useResource } from '../use-resource'
import { KIND_LABELS } from './MovementForm'
import { loadMovements, type MovementKind, type StockMovement } from './movements-api'
import { CELL, FORBIDDEN, HEAD } from './parts'
import { quantityText } from './quantity'
import type { StockItem } from './stock-api'

const WHEN = new Intl.DateTimeFormat('es-ES', {
  timeZone: 'Europe/Madrid',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

/** 10/12 10:30, in the bar's time. */
export function whenText(iso: string): string {
  const part = (type: string) => WHEN.formatToParts(new Date(iso)).find((p) => p.type === type)?.value
  return `${String(part('day'))}/${String(part('month'))} ${String(part('hour'))}:${String(part('minute'))}`
}

/** +2 kg or −0,5 l. */
function changeText(movement: StockMovement, item: StockItem | undefined): string {
  const unit = item?.unit ?? 'unit'
  const sign = movement.delta_milli < 0 ? '−' : '+'
  return `${sign}${quantityText(Math.abs(movement.delta_milli), unit)}`
}

/** "Movimientos": the history of entradas, mermas and recuentos, filtered by item and kind. */
export function MovementsTab({ items }: { items: StockItem[] }) {
  const [itemId, setItemId] = useState('')
  const [kind, setKind] = useState<MovementKind | ''>('')
  const [more, setMore] = useState<StockMovement[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [moreError, setMoreError] = useState<ApiError | null>(null)
  const filter = { ...(itemId && { stockItemId: itemId }), ...(kind && { kind }) }
  const page = useResource(async () => {
    const first = await loadMovements(filter)
    setMore([])
    setCursor(first.next_cursor)
    return first.movements
  }, `${itemId}|${kind}`)
  const byId = new Map(items.map((item) => [item.id, item]))
  const rows = [...(page.data ?? []), ...more]

  const loadMore = async () => {
    if (cursor === null) return
    try {
      const next = await loadMovements(filter, cursor)
      setMore((shown) => [...shown, ...next.movements])
      setCursor(next.next_cursor)
      setMoreError(null)
    } catch (error) {
      setMoreError(error as ApiError)
    }
  }

  return (
    <>
      <div className="flex flex-wrap gap-4">
        <label className={`${LABEL} max-w-xs`}>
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
        <label className={`${LABEL} max-w-xs`}>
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
      </div>
      <Block id="movimientos" title="Movimientos" busy={page.loading}>
        {page.data ? (
          rows.length === 0 ? (
            <p className="font-bold">Todavía no hay movimientos.</p>
          ) : (
            <div className="flex flex-col items-start gap-3">
              <div
                role="region"
                aria-label="Movimientos"
                tabIndex={0}
                className="w-full overflow-x-auto border-2 border-ink"
              >
                <table className="w-full min-w-[44rem] border-collapse [font:var(--text-small)]">
                  <thead>
                    <tr>
                      {['Cuándo', 'Artículo', 'Tipo', 'Cambio', 'Queda', 'Quién', 'Nota'].map((h) => (
                        <th key={h} scope="col" className={HEAD}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((movement) => {
                      const item = byId.get(movement.stock_item_id)
                      return (
                        <tr key={movement.id}>
                          <td className={`${CELL} tabular-nums`}>{whenText(movement.created_at)}</td>
                          <td className={`${CELL} font-bold`}>{item?.name ?? '—'}</td>
                          <td className={CELL}>{KIND_LABELS[movement.kind]}</td>
                          <td className={`${CELL} tabular-nums`}>{changeText(movement, item)}</td>
                          <td className={`${CELL} tabular-nums`}>
                            {quantityText(movement.on_hand_after_milli, item?.unit ?? 'unit')}
                          </td>
                          <td className={CELL}>{movement.staff_name}</td>
                          <td className={CELL}>{movement.note ?? '—'}</td>
                        </tr>
                      )
                    })}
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
