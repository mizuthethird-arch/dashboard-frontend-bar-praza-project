import { useState } from 'react'
import type { ApiError } from '../../../shared/api/errors'
import { Block, BlockFailure, Skeleton } from '../blocks'
import { PRIMARY, SECONDARY } from '../hours/parts'
import { CloseButton, TeamDialog } from '../team/TeamDialog'
import { useResource } from '../use-resource'
import {
  closeCount,
  loadCurrentCount,
  saveCountLines,
  startCount,
  type CountedLine,
  type CountLine,
  type StockCount,
} from './counts-api'
import { whenText } from './movement-text'
import { CAPTION, CELL, FORBIDDEN, HEAD } from './parts'
import { quantityText, toAmount, toMilli, UNIT_LABELS } from './quantity'
import { phoneCards } from '../phone-cards'

const HEADINGS = ['Artículo', 'Esperado', 'Contado', 'Diferencia'] as const

type Filter = 'all' | 'diff' | 'uncounted'

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'Todos' },
  { key: 'diff', label: 'Con diferencia' },
  { key: 'uncounted', label: 'Sin contar' },
]
const BAD_AMOUNT = 'Lo que hay es un número de 0 en adelante.'
const CLOSED_ELSEWHERE = 'Otra persona cerró este recuento.'

/** Sin contar, 0, +0,3 kg or −0,2 kg. */
function differenceText(line: CountLine): string {
  if (line.delta_milli === null) return 'Sin contar'
  if (line.delta_milli === 0) return '0'
  const sign = line.delta_milli < 0 ? '−' : '+'
  return `${sign}${quantityText(Math.abs(line.delta_milli), line.unit)}`
}

function shownBy(filter: Filter, line: CountLine): boolean {
  if (filter === 'diff') return line.delta_milli !== null && line.delta_milli !== 0
  if (filter === 'uncounted') return line.counted_milli === null
  return true
}

const plural = (n: number, one: string, many: string) => `${String(n)} ${n === 1 ? one : many}`

function CloseDialog({
  count,
  busy,
  onConfirm,
  onClose,
}: {
  count: StockCount
  busy: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  const changes = count.lines.filter((line) => line.delta_milli !== null && line.delta_milli !== 0)
  const uncounted = count.lines.filter((line) => line.counted_milli === null).length
  const made = changes.length === 1 ? 'Se creará' : 'Se crearán'
  return (
    <TeamDialog label="¿Cerrar el recuento?" onClose={onClose}>
      <div className="flex items-start justify-between gap-4">
        <h2 className="[font:var(--text-heading)]">¿Cerrar el recuento?</h2>
        <CloseButton onClick={onClose} />
      </div>
      <p>{`${made} ${plural(changes.length, 'movimiento', 'movimientos')} de ajuste con las diferencias.`}</p>
      {uncounted > 0 && (
        <p>{`${plural(uncounted, 'artículo', 'artículos')} sin contar se dejan como están.`}</p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={onClose} className={SECONDARY}>
          Seguir contando
        </button>
        <button type="button" disabled={busy} onClick={onConfirm} className={PRIMARY}>
          Cerrar y ajustar
        </button>
      </div>
    </TeamDialog>
  )
}

/** "Recuento": the full count of every tracked item, saved line by line and closed into adjustments. */
export function CountTab({ onClosed }: { onClosed: () => void }) {
  const count = useResource(() => loadCurrentCount(), 'count')
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [bad, setBad] = useState<Record<string, boolean>>({})
  const [filter, setFilter] = useState<Filter>('all')
  const [message, setMessage] = useState('')
  const [failure, setFailure] = useState<ApiError | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setFailure(null)
    try {
      await action()
    } catch (error) {
      setFailure(error as ApiError)
    } finally {
      setBusy(false)
    }
  }

  const closedElsewhere = () => {
    setMessage(CLOSED_ELSEWHERE)
    setDrafts({})
    count.reload()
  }

  const save = (open: StockCount, lines: CountedLine[], done = '') =>
    run(async () => {
      if (lines.length > 0) {
        const result = await saveCountLines(open.id, lines)
        if (result === 'count_closed') return closedElsewhere()
        count.update(result)
      }
      setDrafts((all) => {
        const rest = { ...all }
        for (const line of lines) delete rest[line.stock_item_id]
        return rest
      })
      if (done) setMessage(done)
    })

  /** The typed quantity of a line in thousandths, or null after marking it wrong. */
  const readDraft = (line: CountLine, text: string): number | null => {
    const milli = toMilli(text, line.unit)
    setBad((all) => ({ ...all, [line.stock_item_id]: milli === null }))
    return milli
  }

  const onLeave = (open: StockCount, line: CountLine) => {
    const text = drafts[line.stock_item_id]
    if (text === undefined) return
    const milli = readDraft(line, text)
    if (milli === null) return
    void save(open, [{ stock_item_id: line.stock_item_id, counted_milli: milli }])
  }

  const saveAll = (open: StockCount) => {
    const lines: CountedLine[] = []
    let wrong = false
    for (const line of open.lines) {
      const text = drafts[line.stock_item_id]
      if (text === undefined) continue
      const milli = readDraft(line, text)
      if (milli === null) wrong = true
      else lines.push({ stock_item_id: line.stock_item_id, counted_milli: milli })
    }
    if (!wrong) void save(open, lines, 'Recuento guardado. Puedes seguir luego.')
  }

  const start = () =>
    run(async () => {
      const result = await startCount()
      if (result === 'count_open') return count.reload()
      setMessage('')
      count.update(result)
    })

  const close = (open: StockCount) =>
    run(async () => {
      const result = await closeCount(open.id)
      setConfirming(false)
      if (result === 'count_closed') return closedElsewhere()
      const changes = open.lines.filter(
        (line) => line.delta_milli !== null && line.delta_milli !== 0,
      )
      setMessage(`Recuento cerrado con ${plural(changes.length, 'ajuste', 'ajustes')}.`)
      count.update(null)
      onClosed()
    })

  const open = count.data
  const notices = (
    <>
      {message && (
        <p role="status" className="font-bold">
          {message}
        </p>
      )}
      {failure && (
        <p role="alert" className="font-bold text-vino">
          {failure.message}
        </p>
      )}
    </>
  )

  if (open === undefined) {
    return (
      <Block id="recuento" title="Recuento" busy={count.loading}>
        {count.error ? (
          <BlockFailure error={count.error} forbidden={FORBIDDEN} onRetry={count.reload} />
        ) : (
          <Skeleton lines={4} />
        )}
      </Block>
    )
  }

  if (open === null) {
    return (
      <div className="flex flex-col items-start gap-4">
        {notices}
        <p className="font-bold">No hay ningún recuento abierto.</p>
        <p>Cuenta todo el stock y cierra el recuento: las diferencias se guardan como ajustes.</p>
        <button type="button" disabled={busy} onClick={() => void start()} className={PRIMARY}>
          Empezar recuento
        </button>
      </div>
    )
  }

  const when = whenText(open.started_at)
  const done = open.lines.filter((line) => line.counted_milli !== null).length
  const shown = open.lines.filter((line) => shownBy(filter, line))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-2">
          <p className={CAPTION}>
            {`Stock · recuento empezado ${when.day} ${when.hour} por ${open.started_by}`}
          </p>
          <h2 className="[font:var(--text-display-m)] uppercase">Recuento</h2>
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => saveAll(open)} className={SECONDARY}>
            Guardar y seguir luego
          </button>
          <button type="button" onClick={() => setConfirming(true)} className={PRIMARY}>
            Cerrar recuento
          </button>
        </div>
      </div>
      {notices}
      <div className="flex flex-wrap items-center gap-3">
        <p className="font-bold">{`${String(done)} de ${String(open.lines.length)} contados`}</p>
        {FILTERS.map((option) => (
          <button
            key={option.key}
            type="button"
            aria-pressed={filter === option.key}
            onClick={() => setFilter(option.key)}
            className={`min-h-11 border-2 border-ink px-3 ${filter === option.key ? 'bg-ink text-paper' : ''}`}
          >
            {option.label}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="font-bold">No hay artículos en este filtro.</p>
      ) : (
        <div
          role="region"
          aria-label="Artículo"
          tabIndex={0}
          className="overflow-x-auto border-2 border-ink"
        >
          <table
            {...phoneCards(HEADINGS)}
            className="w-full min-w-[36rem] border-collapse [font:var(--text-small)]"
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
              {shown.map((line) => {
                const unit = UNIT_LABELS[line.unit]
                const saved =
                  line.counted_milli === null ? '' : toAmount(line.counted_milli, line.unit)
                const wrong = bad[line.stock_item_id] === true
                return (
                  <tr key={line.stock_item_id}>
                    <td className={`${CELL} font-bold`}>{line.name}</td>
                    <td className={`${CELL} tabular-nums`}>
                      {quantityText(line.expected_milli, line.unit)}
                    </td>
                    <td className={CELL}>
                      <label className="flex items-center gap-2">
                        <input
                          inputMode="decimal"
                          aria-label={`Contado de ${line.name} (${unit})`}
                          aria-invalid={wrong}
                          value={drafts[line.stock_item_id] ?? saved}
                          onChange={(change) =>
                            setDrafts((all) => ({
                              ...all,
                              [line.stock_item_id]: change.target.value,
                            }))
                          }
                          onBlur={() => onLeave(open, line)}
                          className={`min-h-11 w-28 border-2 bg-paper px-3 tabular-nums ${wrong ? 'border-vino' : 'border-ink-muted'}`}
                        />
                        <span aria-hidden="true">{unit}</span>
                      </label>
                      {wrong && <p className="mt-1 font-bold text-vino">{BAD_AMOUNT}</p>}
                    </td>
                    <td className={`${CELL} font-bold tabular-nums`}>{differenceText(line)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="[font:var(--text-small)] text-ink-muted">
        Se guarda cada línea al salir del campo. Puedes contar desde el móvil a la vez.
      </p>
      {confirming && (
        <CloseDialog
          count={open}
          busy={busy}
          onConfirm={() => void close(open)}
          onClose={() => setConfirming(false)}
        />
      )}
    </div>
  )
}
