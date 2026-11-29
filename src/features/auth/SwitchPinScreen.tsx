import { useEffect, useRef, useState, type RefObject } from 'react'
import { TEXT_ACTION } from './controls'
import { usePinKeyboard } from './pin-keyboard'
import { PIN_LENGTH, PinBoxes, PinKeypad } from './pin-keys'
import { SpinnerIcon } from './SpinnerIcon'
import { attemptsText, lockText, switchLanding } from './switch-flow'
import type { SwitchOutcome } from './switch-person'

type Status =
  | { kind: 'idle' }
  | { kind: 'wrong'; attemptsLeft: number | null }
  | { kind: 'locked'; until: Date | null }
  | { kind: 'cooling'; seconds: number }
  | { kind: 'failed'; message: string }

const IDLE: Status = { kind: 'idle' }

/** The PIN step for the person picked. The PIN stays in this view's state and goes only to submit. */
export function SwitchPinScreen({
  name,
  submit,
  onSwitched,
  onSessionEnded,
  onBack,
  onEmail,
  headingRef,
}: {
  name: string
  submit: (pin: string) => Promise<SwitchOutcome>
  onSwitched: () => void
  onSessionEnded: () => void
  onBack: () => void
  onEmail: () => void
  headingRef?: RefObject<HTMLHeadingElement | null>
}) {
  const [digits, setDigits] = useState('')
  const [pending, setPending] = useState(false)
  const [status, setStatus] = useState<Status>(IDLE)
  const [now, setNow] = useState(() => new Date())
  const ownHeading = useRef<HTMLHeadingElement>(null)
  const pinHeading = headingRef ?? ownHeading
  const active = useRef(true)

  const locked = status.kind === 'locked'
  const cooling = status.kind === 'cooling'
  const disabled = pending || locked || cooling

  useEffect(() => {
    pinHeading.current?.focus()
  }, [pinHeading])

  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])

  useEffect(() => {
    if (status.kind !== 'cooling') return
    const timer = setTimeout(() => {
      if (status.seconds > 1) return setStatus({ kind: 'cooling', seconds: status.seconds - 1 })
      setStatus(IDLE)
    }, 1000)
    return () => clearTimeout(timer)
  }, [status])

  useEffect(() => {
    if (status.kind !== 'locked') return
    const { until } = status
    const timer = setInterval(() => {
      const current = new Date()
      setNow(current)
      if (until !== null && current >= until) setStatus(IDLE)
    }, 1000)
    return () => clearInterval(timer)
  }, [status])

  const check = async (pin: string) => {
    setPending(true)
    const landing = switchLanding(await submit(pin))
    if (!active.current) return
    if (landing.to === 'home') return onSwitched()
    if (landing.to === 'session-ended') return onSessionEnded()
    setPending(false)
    if (landing.to === 'wrong') {
      return setStatus({ kind: 'wrong', attemptsLeft: landing.attemptsLeft })
    }
    setDigits('')
    if (landing.to === 'locked') {
      setNow(new Date())
      return setStatus({ kind: 'locked', until: landing.until })
    }
    if (landing.to === 'cooling') return setStatus({ kind: 'cooling', seconds: landing.seconds })
    setStatus({ kind: 'failed', message: landing.message })
  }

  const press = (key: string) => {
    if (disabled) return
    const base = status.kind === 'wrong' ? '' : digits
    setStatus(IDLE)
    if (key === 'back') return setDigits(base.slice(0, -1))
    const next = base + key
    setDigits(next)
    if (next.length === PIN_LENGTH) void check(next)
  }

  usePinKeyboard(press, !disabled)

  return (
    <section className="flex flex-col gap-6" aria-labelledby="switch-pin-title">
      <button
        type="button"
        disabled={pending}
        onClick={onBack}
        className={`${TEXT_ACTION} -ml-2 flex items-center gap-2 self-start`}
      >
        <span aria-hidden="true">←</span>
        Volver
      </button>

      <h1
        id="switch-pin-title"
        ref={pinHeading}
        tabIndex={-1}
        className="[font:var(--text-heading)] outline-none"
      >
        Hola, {name}
      </h1>

      {locked ? (
        <div
          role="alert"
          className="flex flex-col gap-3 border-[length:var(--line-hair)] border-ink p-4"
        >
          <p className="font-semibold">PIN bloqueado</p>
          <p>{lockText(status.until, now)}</p>
          <button type="button" className={`${TEXT_ACTION} self-start underline`} onClick={onEmail}>
            Entrar con correo
          </button>
        </div>
      ) : (
        <>
          <PinBoxes filled={digits.length} invalid={status.kind === 'wrong'} busy={pending} />
          {status.kind === 'wrong' ? (
            <p role="alert" className="text-center font-semibold text-vino">
              {attemptsText(status.attemptsLeft)}
            </p>
          ) : null}
          {status.kind === 'failed' ? (
            <p role="alert" className="text-center font-semibold text-vino">
              {status.message}
            </p>
          ) : null}
        </>
      )}

      {cooling ? (
        <p role="timer" className="text-center font-semibold">
          Demasiados intentos. Vuelve a intentarlo en {status.seconds} s.
        </p>
      ) : null}
      {pending ? (
        <div role="status" className="flex items-center justify-center gap-3">
          <SpinnerIcon className="size-6" />
          <p className="font-semibold">Comprobando PIN…</p>
        </div>
      ) : null}

      <PinKeypad disabled={disabled} onKey={press} />
    </section>
  )
}
