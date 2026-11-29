import { useState } from 'react'
import { pinReasonMessage } from '../../auth/pin-set'
import { PIN_LENGTH, PinBoxes, PinKeypad } from '../../auth/pin-keys'
import { usePinKeyboard } from '../../auth/pin-keyboard'
import { ACTION } from '../controls'
import { setMemberPin, type Failed, type Member } from './team'
import { firstNameOf, messageOf } from './team-format'
import { CloseButton, TeamDialog } from './TeamDialog'

/**
 * Sets a temporary PIN for a person. The digits live in this dialog only: they are cleared once the
 * answer comes back, and are never drawn or logged.
 */
export function PinDialog({
  member,
  onClose,
  onDone,
  onSessionEnded,
}: {
  member: Member
  onClose: () => void
  onDone: (firstName: string) => void
  onSessionEnded: () => void
}) {
  const [digits, setDigits] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<Failed | null>(null)
  const firstName = firstNameOf(member.name)

  // The keypad and the keyboard only send digits and 'back'; the keypad is off while a request runs.
  const press = (key: string) => {
    if (key === 'back') setDigits((value) => value.slice(0, -1))
    else setDigits((value) => (value.length < PIN_LENGTH ? value + key : value))
  }
  usePinKeyboard(press, !busy)

  const submit = async () => {
    setBusy(true)
    setFailure(null)
    const outcome = await setMemberPin(member.id, digits)
    setDigits('')
    setBusy(false)
    if (outcome.ok) onDone(firstName)
    else if (outcome.error.kind === 'unauthorized') onSessionEnded()
    else setFailure(outcome)
  }

  return (
    <TeamDialog label={`Restablecer PIN de ${firstName}`} onClose={onClose}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <p className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] text-ink-muted uppercase">
            Seguridad
          </p>
          <h2 className="[font:var(--text-heading)]">{`Restablecer PIN de ${firstName}`}</h2>
        </div>
        <CloseButton onClick={onClose} />
      </div>
      <p className="[font:var(--text-body)]">El PIN actual dejará de funcionar.</p>

      <div className="flex flex-col gap-3">
        <span className="[font:var(--text-price)]">PIN temporal (4 cifras)</span>
        <PinBoxes filled={digits.length} invalid={failure !== null} busy={busy} />
      </div>
      <PinKeypad disabled={busy} onKey={press} />
      <p className="[font:var(--text-small)] text-ink-muted">Evita 1234, 0000 y fechas.</p>

      {failure && (
        <div role="alert" className="flex flex-col gap-1 [font:var(--text-small)] text-vino">
          <p>{messageOf(failure)}</p>
          {failure.reasons?.map((code) => (
            <p key={code}>{pinReasonMessage(code)}</p>
          ))}
        </div>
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
          disabled={busy || digits.length !== PIN_LENGTH}
          onClick={() => void submit()}
          className={`${ACTION} border-[length:var(--line-hair)] border-ink bg-naranja text-on-naranja shadow-block disabled:opacity-40`}
        >
          Restablecer PIN
        </button>
      </div>
    </TeamDialog>
  )
}
