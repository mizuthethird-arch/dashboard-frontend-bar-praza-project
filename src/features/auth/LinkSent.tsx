import { useEffect, useRef, useState } from 'react'
import { PRIMARY_BUTTON, TEXT_ACTION } from './controls'
import {
  CODE_LENGTH,
  CODE_STATE_TITLE,
  RESEND_COOLDOWN_SECONDS,
  SENT_MESSAGE,
  type CodeState,
  type HeadingRef,
} from './login-views-shared'
import { ArrowLeftIcon } from './LoginIcons'

export function CodeBoxes({
  onSubmit,
  pending,
  retry,
  submitLabel = 'Iniciar sesión',
}: {
  onSubmit: (code: string) => void
  pending: boolean
  retry: boolean
  submitLabel?: string
}) {
  const [digits, setDigits] = useState<string[]>(() =>
    Array.from({ length: CODE_LENGTH }, () => ''),
  )
  const boxes = useRef<(HTMLInputElement | null)[]>([])
  const code = digits.join('')

  useEffect(() => {
    if (retry) boxes.current[0]?.focus()
  }, [retry])

  // Writes digits from `start` on, focuses the next empty box, and sends a full code at once.
  const fill = (start: number, typed: string) => {
    const next = [...digits]
    typed.split('').forEach((digit, offset) => {
      if (start + offset < CODE_LENGTH) next[start + offset] = digit
    })
    setDigits(next)
    const focusAt = Math.min(start + typed.length, CODE_LENGTH - 1)
    boxes.current[focusAt]?.focus()
    if (!pending && next.every((digit) => digit !== '')) onSubmit(next.join(''))
  }

  const box = (index: number) => (
    <input
      key={index}
      ref={(node) => {
        boxes.current[index] = node
      }}
      type="text"
      inputMode="numeric"
      autoComplete={index === 0 ? 'one-time-code' : 'off'}
      aria-label={`Dígito ${index + 1} de ${CODE_LENGTH}`}
      value={digits[index]}
      disabled={pending}
      maxLength={CODE_LENGTH}
      onChange={(event) => {
        const typed = event.currentTarget.value.replace(/\D/g, '')
        if (typed === '') {
          const cleared = [...digits]
          cleared[index] = ''
          return setDigits(cleared)
        }
        fill(index, typed.slice(-1))
      }}
      onKeyDown={(event) => {
        if (event.key === 'Backspace' && digits[index] === '' && index > 0) {
          boxes.current[index - 1]?.focus()
        }
      }}
      onPaste={(event) => {
        event.preventDefault()
        fill(index, event.clipboardData.getData('text').replace(/\D/g, ''))
      }}
      className="size-16 border-[length:var(--line-hair)] border-ink bg-paper text-center text-ink [font:var(--text-heading)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink disabled:opacity-40"
    />
  )

  return (
    <>
      <div
        role="group"
        aria-label={`Código de ${CODE_LENGTH} dígitos`}
        className="flex justify-center gap-3"
      >
        {Array.from({ length: CODE_LENGTH }, (_, index) => box(index))}
      </div>
      <button
        type="button"
        disabled={pending || code.length < CODE_LENGTH}
        onClick={() => onSubmit(code)}
        className={`${PRIMARY_BUTTON} disabled:pointer-events-none disabled:opacity-40`}
      >
        {submitLabel}
      </button>
    </>
  )
}

export function LinkSent({
  headingRef,
  onBack,
  onResend,
  onPassword,
  onCode,
  codePending,
  codeKey,
  codeState,
  onNewCode,
  onStart,
}: {
  headingRef: HeadingRef
  onBack: () => void
  onResend: () => void
  onPassword: () => void
  // The visitor typed all six digits, or pressed the button.
  onCode: (code: string) => void
  // True while a code is being checked: the boxes and the buttons are off.
  codePending: boolean
  // Changes after a wrong code or a new link, so the boxes are empty for the next try.
  codeKey: number
  codeState: CodeState
  // Asks for a new code to the same email.
  onNewCode: () => void
  // Leaves the code for the sign-in options.
  onStart: () => void
}) {
  // Reenviar waits for the cooldown before it can be pressed again; the count starts when the
  // link is sent, and again each time Reenviar is pressed.
  // The count is read against a deadline, so a late tick never drifts the count.
  const [resendAt, setResendAt] = useState(() => Date.now() + RESEND_COOLDOWN_SECONDS * 1000)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.ceil((resendAt - now) / 1000))
  const resend = () => {
    setResendAt(Date.now() + RESEND_COOLDOWN_SECONDS * 1000)
    setNow(Date.now())
    onResend()
  }

  const ended = codeState !== 'open'

  return (
    <>
      <button
        type="button"
        onClick={onBack}
        className={`${TEXT_ACTION} -ml-2 flex items-center gap-2 self-start`}
      >
        <ArrowLeftIcon />
        Volver
      </button>

      <div className="flex flex-col gap-2">
        <h1 ref={headingRef} tabIndex={-1} className="[font:var(--text-heading)] outline-none">
          {ended ? CODE_STATE_TITLE[codeState] : 'Revisa tu correo'}
        </h1>
        {!ended && <p className="[font:var(--text-body)] text-ink-muted">{SENT_MESSAGE}</p>}
      </div>

      {codeState === 'expired' && (
        <button type="button" disabled={codePending} onClick={onNewCode} className={PRIMARY_BUTTON}>
          Pedir un código nuevo
        </button>
      )}
      {codeState === 'no-access' && (
        <button type="button" onClick={onStart} className={PRIMARY_BUTTON}>
          Volver al inicio de sesión
        </button>
      )}
      {codeState === 'open' && (
        <>
          <CodeBoxes key={codeKey} onSubmit={onCode} pending={codePending} retry={codeKey > 0} />
          <div className="flex flex-col gap-4">
            <button
              type="button"
              disabled={seconds > 0 || codePending}
              onClick={resend}
              className={`${PRIMARY_BUTTON} disabled:pointer-events-none disabled:opacity-40`}
            >
              {seconds > 0 ? `Reenviar en ${seconds} s` : 'Reenviar'}
            </button>
          </div>
        </>
      )}

      <div className="flex flex-col gap-4">
        <button
          type="button"
          onClick={onPassword}
          className={`${TEXT_ACTION} self-center text-naranja-text underline`}
        >
          Usar contraseña
        </button>
      </div>
    </>
  )
}

// The forgot-password request: an email, and a link that sets a new password is sent if the
// email belongs to the team. A refusal is told in the toast and the form stays as it is.
