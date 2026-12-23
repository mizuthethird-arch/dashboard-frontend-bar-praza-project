import { useState } from 'react'
import { ApprovalDialog } from '../approvals/ApprovalDialog'
import { requestApproval, type Requested } from '../approvals/approvals-api'
import { ApiError } from '../../../shared/api/errors'
import { INPUT, LABEL, PRIMARY, SECONDARY } from '../hours/parts'
import { giveComp, type Bill, type CompReason, type CompRequest } from './bill-api'
import { compableLines, euros, parseEuros, parsePercent, REASONS, refusalText } from './bill-form'
import { Tabs } from './Tabs'

type Kind = 'lines' | 'percent' | 'amount'

const KINDS: { value: Kind; label: string }[] = [
  { value: 'lines', label: 'Invitar líneas' },
  { value: 'percent', label: '% del total' },
  { value: 'amount', label: 'Importe' },
]

/** "Invitación o descuento": lines, a percent or an amount off what is left to pay, with a reason for the report. */
export function CompForm({
  bill,
  canComp,
  onGiven,
  onBack,
}: {
  bill: Bill
  /** Without it, someone who may comp approves it with their PIN. */
  canComp: boolean
  onGiven: () => void
  onBack: () => void
}) {
  const lines = compableLines(bill)
  const [kind, setKind] = useState<Kind>('lines')
  const [picked, setPicked] = useState<string[]>([])
  const [percent, setPercent] = useState('')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState<CompReason>('regular_customer')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [requested, setRequested] = useState<Requested | null>(null)

  const chosen = lines.filter((line) => picked.includes(line.id))
  const pickedCents = chosen.reduce((sum, line) => sum + line.price_cents * line.left, 0)
  const percentValue = parsePercent(percent)
  const amountValue = parseEuros(amount)
  const off =
    kind === 'lines'
      ? pickedCents
      : kind === 'percent'
        ? Math.floor((bill.due_cents * (percentValue ?? 0)) / 100)
        : (amountValue ?? 0)
  const request: CompRequest | null =
    kind === 'lines'
      ? chosen.length > 0
        ? { kind, reason, lines: chosen.map((line) => ({ line_id: line.id, qty: line.left })) }
        : null
      : kind === 'percent'
        ? percentValue !== null
          ? { kind, reason, percent: percentValue }
          : null
        : amountValue !== null && amountValue > 0
          ? { kind, reason, amount_cents: amountValue }
          : null

  async function give() {
    if (!request) return
    setBusy(true)
    setFailure('')
    try {
      if (!canComp) {
        const input = { action: 'comp', order_id: bill.order_id, comp: request } as const
        return setRequested(await requestApproval(input))
      }
      const outcome = await giveComp(bill.order_id, request, crypto.randomUUID())
      if (outcome.kind === 'done') return onGiven()
      setFailure(refusalText(outcome.code))
    } catch (error) {
      const known = error instanceof Error && !(error instanceof ApiError)
      setFailure(known ? error.message : refusalText('network'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <h3 className="[font:var(--text-subheading)]">Invitación o descuento</h3>
      <Tabs label="Qué quitar" value={kind} options={KINDS} onChange={setKind} />

      {kind === 'lines' && (
        <ul className="flex flex-col gap-2">
          {lines.map((line) => (
            <li key={line.id}>
              <label className="flex min-h-12 items-center gap-3 border-[length:var(--line-ui)] border-ink px-3 [font:var(--text-body)]">
                <input
                  type="checkbox"
                  checked={picked.includes(line.id)}
                  onChange={(change) =>
                    setPicked(
                      change.target.checked
                        ? [...picked, line.id]
                        : picked.filter((id) => id !== line.id),
                    )
                  }
                  className="size-6"
                />
                <span className="grow">
                  {line.left}× {line.name}
                </span>
                <span className="tabular-nums">{euros(line.price_cents * line.left)}</span>
              </label>
            </li>
          ))}
          {lines.length === 0 && (
            <li className="[font:var(--text-body)]">Ya no quedan líneas por invitar.</li>
          )}
        </ul>
      )}

      {kind === 'percent' && (
        <label className={`${LABEL} max-w-60`}>
          Porcentaje (1 a 100)
          <input
            inputMode="numeric"
            value={percent}
            onChange={(change) => setPercent(change.target.value)}
            className={INPUT}
          />
        </label>
      )}

      {kind === 'amount' && (
        <label className={`${LABEL} max-w-60`}>
          Importe a quitar
          <input
            inputMode="decimal"
            value={amount}
            placeholder="0,00"
            onChange={(change) => setAmount(change.target.value)}
            className={INPUT}
          />
        </label>
      )}

      <label className={`${LABEL} max-w-80`}>
        Motivo (sale en el informe de invitaciones)
        <select
          value={reason}
          onChange={(change) => setReason(change.target.value as CompReason)}
          className={INPUT}
        >
          {REASONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>

      <p className="[font:var(--text-subheading)]">
        Nuevo total por cobrar{' '}
        <strong className="[font:var(--text-display-m)]">
          {euros(Math.max(bill.due_cents - off, 0))}
        </strong>
      </p>
      {failure && (
        <p role="alert" className="[font:var(--text-small)] text-vino">
          {failure}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={busy || !request} onClick={give} className={PRIMARY}>
          {canComp ? 'Aplicar invitación' : 'Pedir aprobación'}
        </button>
        <button type="button" disabled={busy} onClick={onBack} className={SECONDARY}>
          Volver
        </button>
      </div>
      {requested && (
        <ApprovalDialog {...requested} onApproved={onGiven} onClosed={() => setRequested(null)} />
      )}
    </div>
  )
}
