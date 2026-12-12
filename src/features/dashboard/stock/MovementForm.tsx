import { useRef, useState, type FormEvent } from 'react'
import { INPUT, LABEL, PRIMARY, SECONDARY } from '../hours/parts'
import { KIND_HINTS, KIND_LABELS } from './movement-text'
import { recordMovement, type MovementKind, type NewMovement } from './movements-api'
import { FORM } from './parts'
import { quantityText, toMilli, UNIT_LABELS } from './quantity'
import type { StockItem } from './stock-api'

const KINDS: MovementKind[] = ['in', 'waste', 'count']

const AMOUNT_LABELS: Record<MovementKind, string> = {
  in: 'Cantidad que entra',
  waste: 'Cantidad que sale',
  count: 'Hay ahora',
}

const SAVED: Record<MovementKind, string> = {
  in: 'Entrada guardada',
  waste: 'Merma guardada',
  count: 'Recuento guardado',
}

const CONFLICTS = {
  item_archived: 'El artículo está archivado.',
  not_tracked: 'Este artículo no controla stock.',
}

function levelAfter(kind: MovementKind, quantity: number, onHand: number): number {
  if (kind === 'in') return onHand + quantity
  if (kind === 'waste') return onHand - quantity
  return quantity
}

/**
 * "Nuevo movimiento": an entrada, merma or recuento of one item. A retry of the same movement reuses its
 * Idempotency-Key, so it is never counted twice; a changed movement gets a new key.
 */
export function MovementForm({
  items,
  first,
  onDone,
  onCancel,
}: {
  items: StockItem[]
  first: StockItem
  onDone: (message: string) => void
  onCancel: () => void
}) {
  const [itemId, setItemId] = useState(first.id)
  const [kind, setKind] = useState<MovementKind>('in')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const lastSent = useRef({ body: '', key: '' })
  const item = items.find((entry) => entry.id === itemId) ?? first
  const unit = UNIT_LABELS[item.unit]
  const quantity = toMilli(amount, item.unit)

  const keyFor = (movement: NewMovement) => {
    const body = JSON.stringify(movement)
    if (lastSent.current.body !== body) lastSent.current = { body, key: crypto.randomUUID() }
    return lastSent.current.key
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (quantity === null || (kind !== 'count' && quantity === 0)) {
      return setProblem(
        kind === 'count'
          ? 'Lo que hay es un número de 0 en adelante.'
          : 'La cantidad es un número mayor que 0.',
      )
    }
    const movement = {
      stock_item_id: item.id,
      kind,
      quantity_milli: quantity,
      note: note.trim() || null,
    }
    setBusy(true)
    try {
      const result = await recordMovement(movement, keyFor(movement))
      if (typeof result === 'string') return setProblem(CONFLICTS[result])
      onDone(
        `${SAVED[kind]}: ${item.name}, ahora ${quantityText(result.item.on_hand_milli, item.unit)}.`,
      )
    } catch (error) {
      setProblem((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form aria-label="Nuevo movimiento" onSubmit={save} className={FORM}>
      <h2 className="[font:var(--text-heading)]">Nuevo movimiento</h2>
      <div role="group" aria-label="Tipo" className="flex flex-wrap gap-2">
        {KINDS.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={kind === value}
            onClick={() => setKind(value)}
            className={`flex min-h-11 flex-[1_1_8rem] flex-col items-start border-2 border-ink px-4 py-3 text-left ${kind === value ? 'bg-paper-deep outline-3 -outline-offset-3 outline-naranja' : 'bg-paper'}`}
          >
            <span className="font-bold">{KIND_LABELS[value]}</span>
            <span className="[font:var(--text-small)] text-ink-muted">{KIND_HINTS[value]}</span>
          </button>
        ))}
      </div>
      <label className={LABEL}>
        Artículo
        <select value={item.id} onChange={(e) => setItemId(e.target.value)} className={INPUT}>
          {items.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.name}
            </option>
          ))}
        </select>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label className={LABEL}>
            {`${AMOUNT_LABELS[kind]} (${unit})`}
            <input
              required
              inputMode="decimal"
              aria-describedby="movement-level-hint"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={INPUT}
            />
          </label>
          <span id="movement-level-hint" className="[font:var(--text-small)] text-ink-muted">
            {quantity === null
              ? `Ahora hay ${quantityText(item.on_hand_milli, item.unit)}`
              : `Ahora hay ${quantityText(item.on_hand_milli, item.unit)} → quedarán ${quantityText(levelAfter(kind, quantity, item.on_hand_milli), item.unit)}`}
          </span>
        </div>
        <label className={LABEL}>
          Nota
          <input
            maxLength={200}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className={INPUT}
          />
        </label>
      </div>
      {problem && (
        <p role="alert" className="font-bold">
          {problem}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={onCancel} className={SECONDARY}>
          Cancelar
        </button>
        <button type="submit" disabled={busy} className={PRIMARY}>
          {`Guardar ${KIND_LABELS[kind].toLowerCase()}`}
        </button>
      </div>
    </form>
  )
}
