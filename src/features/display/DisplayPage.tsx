import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { PAIR_ROUTE } from '../auth/routes'
import { connectConsoleStream } from '../dashboard/console-stream'
import { madridTime, orderNumber } from '../dashboard/console/console-board'
import { useDisplay, type Connect } from './useDisplay'

// Three rows of large numbers fit on the screen. Longer lists use the size of the other column.
const MAX_LARGE = 3

function Clock() {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  return (
    <time className="[font:var(--text-display-m)] tabular-nums md:[font:var(--text-display-l)]">
      {madridTime(now)}
    </time>
  )
}

function Numbers({ numbers, className }: { numbers: string[]; className: string }) {
  return (
    <ul className={`flex min-h-0 flex-1 flex-wrap content-start overflow-hidden ${className}`}>
      {numbers.map((number) => (
        <li key={number}>{orderNumber(number)}</li>
      ))}
    </ul>
  )
}

/** The TV of the bar: the order numbers in preparation and ready to pick up, never a name. */
export function DisplayPage({ connect = connectConsoleStream }: { connect?: Connect }) {
  const { board, status } = useDisplay(connect)

  if (status === 'unpaired') {
    return (
      <main className="flex h-dvh flex-col items-center justify-center gap-8 bg-band p-8 text-center text-on-band">
        <h1 className="[font:var(--text-display-m)]">Esta pantalla no está vinculada.</h1>
        <Link
          to={PAIR_ROUTE}
          className="flex min-h-[var(--control-min-height)] items-center border-[length:var(--line-bold)] border-on-band px-8 [font:var(--text-subheading)]"
        >
          Vincular pantalla
        </Link>
      </main>
    )
  }

  return (
    <main className="flex h-dvh flex-col overflow-hidden bg-band font-body text-on-band">
      <header className="flex items-center flex-wrap justify-between gap-x-2 md:gap-x-8 border-b-[length:var(--line-bold)] border-on-band px-4 py-4 md:px-10 md:py-6">
        <p className="text-naranja [font:var(--text-display-m)] md:[font:var(--text-display-l)]">
          PRAZA
        </p>
        <h1 className="[font:var(--text-band-label)] md:[font:var(--text-display-m)]">Recogida</h1>
        <Clock />
      </header>
      {status === 'failed' && (
        <p
          role="alert"
          className="bg-art-orange px-10 py-3 text-center text-art-ink [font:var(--text-subheading)]"
        >
          Sin conexión. Reconectando…
        </p>
      )}
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <section
          aria-label="En preparación"
          className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 border-b-[length:var(--line-bold)] border-on-band p-4 md:gap-8 md:border-r-[length:var(--line-bold)] md:border-b-0 md:p-10"
        >
          <h2 className="text-on-band/70 [font:var(--text-band-label)] md:[font:var(--text-display-m)]">
            En preparación
          </h2>
          <Numbers
            numbers={board.preparing}
            className="gap-x-10 gap-y-6 [font:var(--text-display-l)] md:[font:var(--text-tv-number)]"
          />
        </section>
        <section
          aria-label="Listo · pasa a por él"
          aria-live="polite"
          className="flex min-h-0 min-w-0 flex-[1.4] flex-col gap-4 bg-art-olive p-4 md:gap-8 md:p-10"
        >
          <h2 className="[font:var(--text-band-label)] md:[font:var(--text-display-m)]">
            Listo · pasa a por él
          </h2>
          <Numbers
            numbers={board.ready}
            className={
              board.ready.length > MAX_LARGE
                ? 'gap-x-10 gap-y-6 [font:var(--text-display-l)] md:[font:var(--text-tv-number)]'
                : 'gap-x-12 gap-y-6 [font:var(--text-tv-number)] md:[font:var(--text-tv-number-ready)]'
            }
          />
        </section>
      </div>
      <footer className="border-t-[length:var(--line-bold)] border-on-band px-4 py-4 text-center [font:var(--text-small)] md:px-10 md:[font:var(--text-tv-footer)]">
        Pide en la app o escaneando el QR de tu mesa · solo se muestra el número, nunca el nombre
      </footer>
    </main>
  )
}
