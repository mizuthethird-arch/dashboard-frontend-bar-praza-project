import { useState, type FormEvent } from 'react'
import { INPUT, LABEL, PRIMARY, SECONDARY } from '../hours/parts'
import { recordMovement, type MovementKind } from './movements-api'
import { FORM } from './parts'
import { quantityText, toMilli, UNIT_LABELS } from './quantity'
import type { StockItem } from './stock-api'

export const KIND_LABELS: Record<MovementKind, string> = {
  in: 'Entrada',
  waste: 'Merma',
  count: 'Recuento',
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

/** Entrada, merma or recuento of one item. One key per open form, so a retry never counts twice. */
export function MovementForm({
  item,
  onDone,
  onCancel,
}: {
  item: StockItem
  onDone: (message: string) => void
  onCancel: () => void
}) {
  const [key] = useState(() => crypto.randomUUID())
  const [kind, setKind] = useState<MovementKind>('in')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const unit = UNIT_LABELS[item.unit]
  const title = `Movimiento de ${item.name}`

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const quantity = toMilli(amount, item.unit)
    if (quantity === null || (kind !== 'count' && quantity === 0)) {
      return setProblem(
        kind === 'count' ? 'Lo que hay es un número de 0 en adelante.' : 'La cantidad es un número mayor que 0.',
      )
    }
    setBusy(true)
    try {
      const result = await recordMovement(
        { stock_item_id: item.id, kind, quantity_milli: quantity, note: note.trim() || null },
        key,
      )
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
    <form aria-label={title} onSubmit={save} className={FORM}>
      <h2 className="[font:var(--text-heading)]">{title}</h2>
      <p>{`Hay ${quantityText(item.on_hand_milli, item.unit)}`}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={LABEL}>
          Tipo
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as MovementKind)}
            className={INPUT}
          >
            {(Object.keys(KIND_LABELS) as MovementKind[]).map((value) => (
              <option key={value} value={value}>
                {KIND_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
        <label className={LABEL}>
          {kind === 'count' ? `Hay ahora (${unit})` : `Cantidad (${unit})`}
          <input
            required
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={INPUT}
          />
        </label>
        <label className={`${LABEL} sm:col-span-2`}>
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
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={onCancel} className={SECONDARY}>
          Cancelar
        </button>
        <button type="submit" disabled={busy} className={PRIMARY}>
          Guardar
        </button>
      </div>
    </form>
  )
}
