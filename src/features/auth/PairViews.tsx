import { useEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router'
import { PRIMARY_BUTTON, TEXT_ACTION } from './controls'
import { noticeText, type PairNotice } from './pair-messages'
import { PAIR_CODE_LENGTH } from './pair'
import { PinKeypad } from './pin-keys'
import { SpinnerIcon } from './SpinnerIcon'
import { ThemeToggle } from '../theme/ThemeToggle'
import { LOGIN_ROUTE } from './routes'

// The tablet frame as drawn: the band with the wordmark on the left, the screen's panel on the right.
function PairFrame({ side, children }: { side: ReactNode; children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col bg-paper font-body text-ink md:flex-row">
      <aside className="flex flex-col justify-between gap-8 bg-band p-8 text-on-band md:w-[30rem] md:p-11">
        <div className="flex items-center justify-between gap-4">
          <p className="text-naranja [font:var(--text-display-m)]">
            PRAZA <small className="[font:var(--text-caption)]">BAR</small>
          </p>
          <ThemeToggle />
        </div>
        {side}
      </aside>
      <section className="flex flex-1 items-center justify-center p-8">
        <div className="flex w-full max-w-md flex-col gap-6">{children}</div>
      </section>
    </main>
  )
}

// The six boxes that show the digits typed. The box after the last digit is outlined while the
// code can still be typed.
function CodeBoxes({
  digits,
  invalid,
  cursor,
}: {
  digits: string
  invalid: boolean
  cursor: boolean
}) {
  return (
    <div role="group" aria-label="Código de vinculación" className="flex justify-center gap-3">
      {Array.from({ length: PAIR_CODE_LENGTH }, (_, index) => (
        <span
          key={index}
          aria-hidden="true"
          className={`flex h-16 w-13 items-center justify-center border-[length:var(--line-hair)] bg-paper [font:var(--text-heading)] ${invalid ? 'border-vino' : 'border-ink'} ${cursor && index === digits.length ? 'outline-3 outline-offset-2 outline-naranja' : ''}`}
        >
          {digits[index] ?? ''}
        </span>
      ))}
    </div>
  )
}

export function PairEntryView({
  digits,
  pending,
  notice,
  keysOff,
  onKey,
  onRetry,
}: {
  digits: string
  pending: boolean
  notice?: PairNotice
  keysOff: boolean
  onKey: (key: string) => void
  onRetry: () => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    heading.current?.focus()
  }, [])

  const refused = notice?.kind === 'invalid' || notice?.kind === 'expired'

  return (
    <PairFrame
      side={
        <div className="flex flex-col gap-2">
          <p className="[font:var(--text-subheading)]">Dispositivo sin vincular</p>
          <p className="text-on-band/70 [font:var(--text-small)]">
            Este dispositivo todavía no pertenece al bar.
          </p>
        </div>
      }
    >
      <div className="flex flex-col gap-2">
        <p className="text-ink-muted [font:var(--text-caption)] uppercase">
          Vincular este dispositivo
        </p>
        <h1 ref={heading} tabIndex={-1} className="[font:var(--text-heading)] outline-none">
          Escribe el código del panel
        </h1>
        <p className="text-ink-muted [font:var(--text-body)]">
          El encargado lo ve en Personal y ajustes › Dispositivos. Caduca a los 10 minutos.
        </p>
      </div>

      <CodeBoxes digits={digits} invalid={refused} cursor={!pending} />
      <p role="status" className="sr-only">
        {`${digits.length} de ${PAIR_CODE_LENGTH} dígitos introducidos`}
      </p>

      {pending ? (
        <div role="status" className="flex items-center justify-center gap-3">
          <SpinnerIcon className="size-6" />
          <p className="font-semibold">Vinculando…</p>
        </div>
      ) : null}

      {notice?.kind === 'cooling' ? (
        <p role="timer" className="text-center font-semibold">
          {noticeText(notice)}
        </p>
      ) : null}
      {notice && notice.kind !== 'cooling' ? (
        <div className="flex flex-col items-center gap-2">
          <p role="alert" className="text-center font-semibold text-vino">
            {noticeText(notice)}
          </p>
          {notice.kind === 'expired' ? (
            <button type="button" onClick={onRetry} className={TEXT_ACTION}>
              Intentar de nuevo
            </button>
          ) : null}
        </div>
      ) : null}

      <PinKeypad disabled={keysOff} onKey={onKey} />
    </PairFrame>
  )
}

export function PairedView({ deviceName }: { deviceName: string }) {
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    heading.current?.focus()
  }, [])

  return (
    <PairFrame
      side={
        <div className="flex flex-col gap-2">
          <p className="[font:var(--text-subheading)]">Dispositivo vinculado</p>
          <p className="text-on-band/70 [font:var(--text-small)]">Bar Praza</p>
        </div>
      }
    >
      <span
        aria-hidden="true"
        className="flex size-24 items-center justify-center self-center border-[length:var(--line-hair)] border-ink bg-olive text-paper"
      >
        <svg
          width="48"
          height="48"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="10" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      </span>
      <div className="flex flex-col gap-2 text-center">
        <h1 ref={heading} tabIndex={-1} className="[font:var(--text-heading)] outline-none">
          Tablet vinculada
        </h1>
        <p className="text-ink-muted [font:var(--text-body)]">
          Ahora es <b className="text-ink">{deviceName}</b> de Bar Praza. Cada persona entra con su
          correo la primera vez y después con su PIN.
        </p>
      </div>
      <Link to={LOGIN_ROUTE} replace className={PRIMARY_BUTTON}>
        Empezar
      </Link>
    </PairFrame>
  )
}
