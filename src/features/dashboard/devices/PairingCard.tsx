import { useEffect, useId, useState, type RefObject } from 'react'
import type { ApiError } from '../../../shared/api/errors'
import { pairingLinkFor } from '../../auth/pair'
import { Block } from '../blocks'
import { ACTION } from '../controls'
import { countdownText, groupCode, kindLabel, secondsUntil } from './device-format'
import { createPairingCode, isDeviceName, PAIRING_KINDS, type PairingKind } from './devices'

type Issued = { code: string; expiresAt: Date }

/**
 * Makes the six-digit code a new tablet or phone is paired with, and a link that carries it in its fragment. The code lives only on this
 * screen: it counts down to its expiry, then it is replaced by a notice and a new code is asked for.
 */
export function PairingCard({
  nameRef,
  onSessionEnded,
}: {
  nameRef: RefObject<HTMLInputElement | null>
  onSessionEnded: () => void
}) {
  const nameId = useId()
  const kindId = useId()
  const [name, setName] = useState('')
  const [kind, setKind] = useState<PairingKind>(PAIRING_KINDS[0])
  const [issued, setIssued] = useState<Issued | null>(null)
  const [now, setNow] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const [linkNotice, setLinkNotice] = useState('')

  useEffect(() => {
    if (!issued) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [issued])

  const secondsLeft = issued ? secondsUntil(issued.expiresAt, now) : 0
  const shown = issued && secondsLeft > 0 ? issued : null
  const expired = issued !== null && secondsLeft === 0
  const nameValid = isDeviceName(name.trim())

  const generate = async () => {
    setBusy(true)
    setError(null)
    const outcome = await createPairingCode(kind, name)
    setBusy(false)
    if (!outcome.ok) {
      if (outcome.error.kind === 'unauthorized') onSessionEnded()
      else setError(outcome.error)
      return
    }
    setNow(Date.now())
    setLinkNotice('')
    setIssued({ code: outcome.code, expiresAt: outcome.expiresAt })
  }

  const copyLink = async () => {
    if (!shown) return
    const link = pairingLinkFor(window.location.origin, import.meta.env.BASE_URL, shown.code)
    try {
      await navigator.clipboard.writeText(link)
      setLinkNotice('Enlace copiado')
    } catch {
      setLinkNotice('No se pudo copiar el enlace.')
    }
  }

  return (
    <Block id="vincular-dispositivo" title="Vincular una tablet nueva" className="gap-5">
      <p className="[font:var(--text-small)] text-ink-muted">
        En la tablet, abre Bar Praza y elige «Vincular este dispositivo». Escribe el código que
        aparece aquí, o copia el enlace y ábrelo en la tablet.
      </p>

      <div className="flex flex-col gap-2">
        <label htmlFor={nameId} className="[font:var(--text-small)]">
          Nombre del dispositivo
        </label>
        <input
          id={nameId}
          ref={nameRef}
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="min-h-[var(--control-min-height)] border-[length:var(--line-hair)] border-ink bg-paper px-3 [font:var(--text-body)] text-ink"
        />
        <p className="[font:var(--text-small)] text-ink-muted">Entre 1 y 80 caracteres.</p>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor={kindId} className="[font:var(--text-small)]">
          Uso
        </label>
        <select
          id={kindId}
          value={kind}
          onChange={(event) => setKind(pickedKind(event.target.value, kind))}
          className="min-h-[var(--control-min-height)] border-[length:var(--line-hair)] border-ink bg-paper px-3 [font:var(--text-body)] text-ink"
        >
          {PAIRING_KINDS.map((item) => (
            <option key={item} value={item}>
              {kindLabel(item)}
            </option>
          ))}
        </select>
      </div>

      <button
        type="button"
        disabled={!nameValid || busy}
        onClick={() => void generate()}
        className={`${ACTION} border-[length:var(--line-hair)] border-ink bg-paper shadow-block disabled:opacity-40`}
      >
        {issued ? 'Código nuevo' : 'Generar código'}
      </button>

      {shown && (
        <div className="flex flex-col items-center gap-2 bg-band p-6 text-on-band">
          <p className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase">
            Código de vinculación
          </p>
          <p className="[font:var(--text-display-m)] tabular-nums">{groupCode(shown.code)}</p>
          <p className="[font:var(--text-small)]">{`Caduca en ${countdownText(secondsLeft)}`}</p>
          <button
            type="button"
            onClick={() => void copyLink()}
            className={`${ACTION} border-[length:var(--line-hair)] border-on-band`}
          >
            Copiar enlace
          </button>
          <p aria-live="polite" className="[font:var(--text-small)]">
            {linkNotice}
          </p>
        </div>
      )}
      <p role="status" className={expired ? 'text-vino [font:var(--text-small)]' : 'sr-only'}>
        {expired ? EXPIRED_NOTICE : shown ? 'Código generado' : ''}
      </p>
      {error && (
        <p role="alert" className="[font:var(--text-small)] text-vino">
          {error.message}
        </p>
      )}
    </Block>
  )
}

const EXPIRED_NOTICE = 'El código ha caducado. Pide uno nuevo.'

// The kind the select holds, or the one it held before when the value is not a kind the page makes.
function pickedKind(value: string, previous: PairingKind): PairingKind {
  return PAIRING_KINDS.find((item) => item === value) ?? previous
}
