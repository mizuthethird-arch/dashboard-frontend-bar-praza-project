import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../../../shared/api/errors'
import { PIN_NEW_ROUTE } from '../../auth/routes'
import { INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { TeamDialog } from '../team/TeamDialog'
import { timeOf } from './format'
import { clock, type PunchKind, type PunchRefusal } from './timeclock-api'

const PIN_FORMAT = /^\d{4,8}$/
const TRY_AGAIN = 'No pudimos comprobar el PIN. Inténtalo de nuevo.'

function wordsOf(refusal: PunchRefusal): string {
  if (refusal.kind === 'wrong') {
    const left = refusal.attemptsLeft
    return `PIN incorrecto. ${left === 1 ? 'Te queda 1 intento' : `Te quedan ${left} intentos`}.`
  }
  if (refusal.kind === 'locked' && refusal.lockedUntil) {
    return `PIN bloqueado hasta las ${timeOf(refusal.lockedUntil)}.`
  }
  if (refusal.kind === 'locked') return 'PIN bloqueado. Inténtalo más tarde.'
  return 'Todavía no tienes PIN.'
}

/** Asks for one's own PIN to clock in or out. The PIN is emptied after every try and never kept. */
export function PinDialog({
  kind,
  label,
  onDone,
  onClose,
}: {
  kind: PunchKind
  label: string
  onDone: () => void
  onClose: () => void
}) {
  const [pin, setPin] = useState('')
  const [noPin, setNoPin] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  const { saving, status, run, refuse } = useSave()

  const punch = async () => {
    try {
      const outcome = await clock(kind, { pin })
      if (outcome.ok || outcome.kind === 'conflict') return onDone()
      setNoPin(outcome.kind === 'no-pin')
      throw new Error(wordsOf(outcome))
    } catch (error) {
      if (error instanceof ApiError && error.kind === 'server') {
        throw new Error(TRY_AGAIN, { cause: error })
      }
      throw error
    } finally {
      setPin('')
      field.current?.focus()
    }
  }

  const send = (event: FormEvent) => {
    event.preventDefault()
    if (PIN_FORMAT.test(pin)) void run(punch)
    else refuse('El PIN tiene de 4 a 8 cifras.')
  }

  return (
    <TeamDialog label={label} onClose={onClose}>
      <h2 className="[font:var(--text-heading)]">{label}</h2>
      <form onSubmit={send} noValidate className="flex flex-col gap-4">
        <label className={LABEL}>
          PIN
          <input
            ref={field}
            type="password"
            inputMode="numeric"
            autoComplete="off"
            value={pin}
            onChange={(event) => setPin(event.target.value)}
            className={INPUT}
          />
        </label>
        {status}
        {noPin && (
          <Link to={PIN_NEW_ROUTE} className="underline">
            Crear mi PIN
          </Link>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onClose} className={SECONDARY}>
            Cancelar
          </button>
          <button type="submit" disabled={saving} className={PRIMARY}>
            {label}
          </button>
        </div>
      </form>
    </TeamDialog>
  )
}
