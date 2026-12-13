import { Link } from 'react-router'
import { PRIMARY_BUTTON } from '../auth/controls'
import { DASHBOARD_ROUTE } from '../auth/routes'

/** Shown in place of a page the visitor's role cannot open. */
export function NoAccess() {
  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center gap-6 px-6 py-12 text-center">
      <div
        aria-hidden="true"
        className="flex flex-col items-center gap-2 border-[length:var(--line-hair)] border-ink bg-band px-8 py-6 shadow-block"
      >
        <span className="text-naranja [font-family:var(--typeface-display)] text-[length:var(--wordmark-letter-size)] leading-none">
          PRAZA
        </span>
        <span className="tracking-[var(--wordmark-tracking)] text-on-band [font:var(--text-band-label-mobile)]">
          BAR
        </span>
      </div>
      <div className="flex flex-col gap-2">
        <h1 className="[font:var(--text-display-m)] uppercase">Sin acceso</h1>
        <p className="[font:var(--text-body)] text-ink-muted">Tu rol no puede abrir esta página.</p>
      </div>
      <Link to={DASHBOARD_ROUTE} className={`${PRIMARY_BUTTON} w-auto px-6`}>
        Volver al resumen
      </Link>
    </main>
  )
}
