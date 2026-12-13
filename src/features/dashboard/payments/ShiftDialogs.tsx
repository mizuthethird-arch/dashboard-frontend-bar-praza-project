import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useExitMotion } from '../exit-motion'
import { keepFocusInside } from '../focus-trap'
import { INPUT, LABEL, PRIMARY, SECONDARY } from '../hours/parts'
import { euros } from './bill-form'
import { closeShift, openShift, type Shift } from './shift-api'
import {
  differenceText,
  MAX_NOTE,
  MIN_NOTE,
  parseCount,
  parseOpeningFloat,
  shiftRefusalText,
  signedEuros,
} from './shift-form'

const ROW =
  'flex items-baseline justify-between gap-4 border-b-[length:var(--line-hair)] border-ink py-2 [font:var(--text-body)]'
const ERROR = '[font:var(--text-small)] text-vino'

function Shell({
  title,
  onExit,
  children,
}: {
  title: string
  onExit: () => void
  children: (exit: () => void) => ReactNode
}) {
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  const { leaving, exit } = useExitMotion(onExit)
  useEffect(() => panel.current?.focus(), [])
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') exit()
    else keepFocusInside(event)
  }
  return (
    <div
      data-motion="backdrop"
      data-leaving={leaving || undefined}
      className="fixed inset-0 z-[var(--z-dialog)] flex items-end justify-center bg-band/60 p-4 sm:items-center"
    >
      <div
        ref={panel}
        tabIndex={-1}
        data-motion="modal"
        data-leaving={leaving || undefined}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
        className="flex max-h-full w-full max-w-xl flex-col gap-4 overflow-y-auto border-[length:var(--line-hair)] border-ink bg-paper p-6 text-ink shadow-block"
      >
        <header className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="[font:var(--text-heading)]">
            {title}
          </h2>
          <button type="button" aria-label="Cerrar" onClick={exit} className={SECONDARY}>
            Cerrar
          </button>
        </header>
        {children(exit)}
      </div>
    </div>
  )
}

/** Opens today's shift with the cash in the till, typed in euros and sent as cents. */
export function OpenShiftDialog({
  onClose,
  onChanged,
}: {
  onClose: () => void
  onChanged: () => void
}) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const cents = parseOpeningFloat(text)
  const typedBadly = text.trim() !== '' && cents === null

  async function open() {
    if (cents === null) return
    setBusy(true)
    setFailure('')
    try {
      const outcome = await openShift(cents, crypto.randomUUID())
      if (outcome.kind === 'done') {
        onChanged()
        return onClose()
      }
      setFailure(shiftRefusalText(outcome.code))
    } catch {
      setFailure(shiftRefusalText('network'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell title="Abrir turno" onExit={onClose}>
      {() => (
        <div className="flex flex-col gap-4">
          <label className={`${LABEL} max-w-60`}>
            Fondo de caja (€)
            <input
              inputMode="decimal"
              value={text}
              placeholder="250,00"
              onChange={(change) => setText(change.target.value)}
              className={INPUT}
            />
          </label>
          {typedBadly && (
            <p role="alert" className={ERROR}>
              El fondo va de 0 € a 10.000 €, por ejemplo 250,00.
            </p>
          )}
          {failure && (
            <p role="alert" className={ERROR}>
              {failure}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy || cents === null}
              onClick={open}
              className={PRIMARY}
            >
              Abrir turno con {euros(cents ?? 0)}
            </button>
          </div>
        </div>
      )}
    </Shell>
  )
}

/**
 * Closes the shift with the cash counted. It shows the expected cash and the difference as the count is typed;
 * a difference needs a note. A last step asks to confirm, because a closed shift cannot be opened again.
 */
export function CloseShiftDialog({
  shift,
  onClose,
  onChanged,
}: {
  shift: Shift
  onClose: () => void
  onChanged: () => void
}) {
  const [text, setText] = useState('')
  const [note, setNote] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const counted = parseCount(text)
  const difference = counted === null ? null : counted - shift.expected_cash_cents
  const noteText = note.trim()
  const noteNeeded = difference !== null && difference !== 0
  const noteOk = noteText.length >= MIN_NOTE && noteText.length <= MAX_NOTE
  const ready = counted !== null && (!noteNeeded || noteOk)
  const { totals } = shift

  async function close() {
    if (counted === null) return
    setBusy(true)
    setFailure('')
    try {
      const outcome = await closeShift(
        shift.id,
        { counted_cash_cents: counted, ...(noteNeeded ? { note: noteText } : {}) },
        crypto.randomUUID(),
      )
      if (outcome.kind === 'done') {
        onChanged()
        return onClose()
      }
      setFailure(shiftRefusalText(outcome.code))
    } catch {
      setFailure(shiftRefusalText('network'))
    } finally {
      setConfirming(false)
      setBusy(false)
    }
  }

  return (
    <Shell title={confirming ? '¿Cerrar el turno?' : 'Cerrar turno'} onExit={onClose}>
      {() =>
        confirming ? (
          <div className="flex flex-col gap-4">
            <p className="[font:var(--text-body)]">
              Contado {euros(counted ?? 0)} de {euros(shift.expected_cash_cents)} esperados.{' '}
              {differenceText(difference ?? 0)} Un turno cerrado no se puede abrir otra vez.
            </p>
            <div className="flex flex-wrap gap-3">
              <button type="button" disabled={busy} onClick={close} className={PRIMARY}>
                Sí, cerrar turno
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirming(false)}
                className={SECONDARY}
              >
                Seguir contando
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <dl>
              <div className={ROW}>
                <dt>Fondo inicial</dt>
                <dd className="tabular-nums">{euros(shift.float_cents)}</dd>
              </div>
              <div className={ROW}>
                <dt>Efectivo cobrado</dt>
                <dd className="tabular-nums">{euros(totals.cash_cents)}</dd>
              </div>
              <div className={ROW}>
                <dt>Devoluciones en efectivo</dt>
                <dd className="tabular-nums">{refundedText(totals.cash_refunded_cents)}</dd>
              </div>
              <div className={ROW}>
                <dt className="[font:var(--text-subheading)]">Efectivo esperado</dt>
                <dd className="tabular-nums">{euros(shift.expected_cash_cents)}</dd>
              </div>
              <div className={ROW}>
                <dt>Tarjeta (datáfono)</dt>
                <dd className="tabular-nums">{euros(totals.card_terminal_cents)}</dd>
              </div>
              <div className={ROW}>
                <dt>Invitaciones</dt>
                <dd className="tabular-nums">{euros(totals.comped_cents)}</dd>
              </div>
            </dl>
            <label className={`${LABEL} max-w-60`}>
              Efectivo contado (€)
              <input
                inputMode="decimal"
                value={text}
                onChange={(change) => setText(change.target.value)}
                className={INPUT}
              />
            </label>
            {text.trim() !== '' && counted === null && (
              <p role="alert" className={ERROR}>
                Escribe el efectivo contado en euros, por ejemplo 851,20.
              </p>
            )}
            {difference !== null && (
              <p
                className={`border-[length:var(--line-hair)] p-3 [font:var(--text-body)] ${difference === 0 ? 'border-olive' : 'border-vino bg-vino text-paper'}`}
              >
                <strong>Diferencia {signedEuros(difference)}</strong>
                <br />
                {differenceText(difference)}
              </p>
            )}
            {noteNeeded && (
              <label className={LABEL}>
                Motivo de la diferencia
                <input
                  value={note}
                  maxLength={MAX_NOTE}
                  onChange={(change) => setNote(change.target.value)}
                  className={INPUT}
                />
              </label>
            )}
            {failure && (
              <p role="alert" className={ERROR}>
                {failure}
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={!ready}
                onClick={() => setConfirming(true)}
                className={PRIMARY}
              >
                Cerrar turno
              </button>
            </div>
          </div>
        )
      }
    </Shell>
  )
}

const refundedText = (cents: number) => (cents > 0 ? `−${euros(cents)}` : euros(0))
