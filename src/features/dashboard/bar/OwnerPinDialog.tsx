import { useState } from 'react'
import { PIN_LENGTH, PinBoxes, PinKeypad } from '../../auth/pin-keys'
import { usePinKeyboard } from '../../auth/pin-keyboard'
import { ACTION } from '../controls'
import { CloseButton, TeamDialog } from '../team/TeamDialog'
import { confirmPin, type PinOutcome } from './venue'

type Refused = Exclude<PinOutcome, { ok: true }>

const clock = new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit' })

function messageOf(refused: Refused): string {
  if (refused.kind === 'wrong') {
    const left = refused.attemptsLeft
    if (left === null) return 'PIN incorrecto.'
    return `PIN incorrecto. ${left === 1 ? 'Queda 1 intento' : `Quedan ${left} intentos`}.`
  }
  if (refused.kind === 'locked') {
    const until = refused.lockedUntil
    return until
      ? `PIN bloqueado hasta las ${clock.format(until)}.`
      : 'PIN bloqueado. Inténtalo más tarde.'
  }
  if (refused.kind === 'forbidden') return 'No tienes permiso para cambiar los ajustes.'
  if (refused.kind === 'rate-limited') return 'Demasiados intentos. Vuelve a intentarlo más tarde.'
  return 'No pudimos comprobar el PIN. Inténtalo de nuevo.'
}

/** Asks for the signed-in person's PIN before a sensitive change. The digits stay in this dialog. */
export function OwnerPinDialog({
  onConfirmed,
  onClose,
  onSessionEnded,
}: {
  onConfirmed: (confirmation: string) => void
  onClose: () => void
  onSessionEnded: () => void
}) {
  const [digits, setDigits] = useState('')
  const [busy, setBusy] = useState(false)
  const [refused, setRefused] = useState<Refused | null>(null)
  const disabled = busy || refused?.kind === 'locked' || refused?.kind === 'forbidden'

  const press = (key: string) => {
    if (key === 'back') setDigits((value) => value.slice(0, -1))
    else setDigits((value) => (value.length < PIN_LENGTH ? value + key : value))
  }
  usePinKeyboard(press, !disabled)

  const submit = async () => {
    setBusy(true)
    setRefused(null)
    const outcome = await confirmPin(digits)
    setDigits('')
    setBusy(false)
    if (outcome.ok) onConfirmed(outcome.confirmation)
    else if (outcome.kind === 'session-ended') onSessionEnded()
    else setRefused(outcome)
  }

  return (
    <TeamDialog label="Confirma con tu PIN" onClose={onClose}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <p className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] text-ink-muted uppercase">
            Seguridad
          </p>
          <h2 className="[font:var(--text-heading)]">Confirma con tu PIN</h2>
        </div>
        <CloseButton onClick={onClose} />
      </div>
      <p className="[font:var(--text-body)]">
        Este cambio afecta a la web pública y a los pedidos.
      </p>
      <PinBoxes filled={digits.length} invalid={refused !== null} busy={busy} />
      <PinKeypad disabled={disabled} onKey={press} />
      {refused && (
        <p role="alert" className="[font:var(--text-small)] text-vino">
          {messageOf(refused)}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <button
          type="button"
          onClick={onClose}
          className={`${ACTION} border-[length:var(--line-hair)] border-ink bg-paper`}
        >
          Cancelar
        </button>
        <button
          type="button"
          disabled={disabled || digits.length !== PIN_LENGTH}
          onClick={() => void submit()}
          className={`${ACTION} border-[length:var(--line-hair)] border-ink bg-naranja text-on-naranja shadow-block disabled:opacity-40`}
        >
          Confirmar
        </button>
      </div>
    </TeamDialog>
  )
}
