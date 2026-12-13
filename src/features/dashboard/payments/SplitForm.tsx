import { useState } from 'react'
import { INPUT, LABEL, PRIMARY, SECONDARY } from '../hours/parts'
import { createSplit, type Bill, type SplitRequest } from './bill-api'
import {
  accountLabel,
  accountTotal,
  equalPreview,
  euros,
  groupsFrom,
  MAX_PEOPLE,
  MIN_PEOPLE,
  parseEuros,
  refusalText,
  unitsOf,
} from './bill-form'
import { Tabs } from './Tabs'

type Mode = 'equal' | 'items' | 'amount'

const MODES: { value: Mode; label: string }[] = [
  { value: 'equal', label: 'A partes iguales' },
  { value: 'items', label: 'Por platos' },
  { value: 'amount', label: 'Por importe' },
]

const STEP =
  'grid size-12 place-items-center border-[length:var(--line-ui)] border-ink bg-paper-deep [font:var(--text-subheading)]'

/** "Dividir la cuenta": equal parts, accounts of dishes or a typed amount. The parts always add up to what is left. */
export function SplitForm({
  bill,
  onCreated,
  onBack,
}: {
  bill: Bill
  onCreated: () => void
  onBack: () => void
}) {
  const due = bill.due_cents
  const untouched = bill.paid_cents + bill.comped_cents === 0
  const [mode, setMode] = useState<Mode>('equal')
  const [people, setPeople] = useState(MIN_PEOPLE)
  const [typed, setTyped] = useState('')
  const [accounts, setAccounts] = useState(2)
  const units = unitsOf(bill.items)
  const [accountOf, setAccountOf] = useState<number[]>(() => units.map(() => 0))
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')

  const preview = equalPreview(due, people)
  const first = parseEuros(typed)
  const groups = groupsFrom(units, accountOf, accounts)
  const request: SplitRequest | null =
    mode === 'equal'
      ? { mode, people }
      : mode === 'amount'
        ? first !== null && first > 0 && first < due
          ? { mode, amounts_cents: [first, due - first] }
          : null
        : groups.every((group) => group.lines.length > 0)
          ? { mode, groups }
          : null

  async function split() {
    if (!request) return
    setBusy(true)
    setFailure('')
    try {
      const outcome = await createSplit(bill.order_id, request, crypto.randomUUID())
      if (outcome.kind === 'done') return onCreated()
      setFailure(refusalText(outcome.code))
    } catch {
      setFailure(refusalText('network'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <h3 className="[font:var(--text-subheading)]">Dividir la cuenta</h3>
      <Tabs label="Cómo dividir" value={mode} options={MODES} onChange={setMode} />

      {mode === 'equal' && (
        <div className="flex flex-wrap items-center gap-6">
          <div className="flex items-center gap-3">
            <span className="[font:var(--text-small)]">Personas</span>
            <button
              type="button"
              aria-label="Menos personas"
              disabled={people <= MIN_PEOPLE}
              onClick={() => setPeople(people - 1)}
              className={STEP}
            >
              −
            </button>
            <output
              aria-label="Personas"
              className="min-w-8 text-center [font:var(--text-display-m)]"
            >
              {people}
            </output>
            <button
              type="button"
              aria-label="Más personas"
              disabled={people >= MAX_PEOPLE}
              onClick={() => setPeople(people + 1)}
              className={STEP}
            >
              +
            </button>
          </div>
          <p className="[font:var(--text-small)]">
            Cada parte{' '}
            <strong className="[font:var(--text-display-m)]">{euros(preview.each)}</strong>
            {preview.extra > 0 && (
              <span className="block">
                La primera parte lleva {euros(preview.extra)} más por redondeo
              </span>
            )}
          </p>
        </div>
      )}

      {mode === 'amount' && (
        <div className="flex flex-wrap items-end gap-6">
          <label className={`${LABEL} max-w-60`}>
            Importe de esta parte
            <input
              inputMode="decimal"
              value={typed}
              placeholder="0,00"
              onChange={(change) => setTyped(change.target.value)}
              className={INPUT}
            />
          </label>
          <p className="[font:var(--text-small)]">
            Queda por cobrar{' '}
            <strong className="[font:var(--text-display-m)]">
              {euros(first !== null && first < due ? due - first : due)}
            </strong>
          </p>
        </div>
      )}

      {mode === 'items' && !untouched && (
        <p role="alert" className="[font:var(--text-small)] text-vino">
          Por platos solo se puede dividir una cuenta sin cobros ni invitaciones. Usa partes iguales
          o por importe.
        </p>
      )}
      {mode === 'items' && untouched && (
        <div className="flex flex-col gap-3">
          <ul className="flex flex-col gap-2">
            {units.map((unit, index) => (
              <li key={unit.key} className="flex items-center gap-3 [font:var(--text-body)]">
                <span className="grow">
                  {unit.name} · {euros(unit.price_cents)}
                </span>
                <select
                  aria-label={`Cuenta de ${unit.name} ${String(unit.ordinal)}`}
                  value={accountOf[index]}
                  onChange={(change) =>
                    setAccountOf(
                      accountOf.map((value, i) =>
                        i === index ? Number(change.target.value) : value,
                      ),
                    )
                  }
                  className={`${INPUT} max-w-40`}
                >
                  {Array.from({ length: accounts }, (_, account) => (
                    <option key={account} value={account}>
                      {accountLabel(account)}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
          <ul className="flex flex-wrap gap-4 [font:var(--text-small)]">
            {groups.map((group, account) => (
              <li key={group.label}>
                <strong>{group.label}</strong> · {euros(accountTotal(units, accountOf, account))}
              </li>
            ))}
          </ul>
          <button
            type="button"
            disabled={accounts >= MAX_PEOPLE}
            onClick={() => setAccounts(accounts + 1)}
            className={`${SECONDARY} self-start`}
          >
            Nueva cuenta
          </button>
        </div>
      )}

      {failure && (
        <p role="alert" className="[font:var(--text-small)] text-vino">
          {failure}
        </p>
      )}
      <p className="[font:var(--text-small)]">
        Cada parte se cobra por separado y queda unida a esta cuenta.
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy || !request || (mode === 'items' && !untouched)}
          onClick={split}
          className={PRIMARY}
        >
          Dividir
        </button>
        <button type="button" disabled={busy} onClick={onBack} className={SECONDARY}>
          Volver
        </button>
      </div>
    </div>
  )
}
