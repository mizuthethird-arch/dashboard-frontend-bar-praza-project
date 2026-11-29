import { Link } from 'react-router'
import { CONTROL } from '../auth/controls'
import { SWITCH_ROUTE } from '../auth/routes'

// Placeholder: the real console arrives with its own task. It exists so the kitchen and the
// floor have a protected home after a magic link.
export function ConsolePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-paper font-body text-ink">
      <h1 className="[font:var(--text-heading)]">Consola</h1>
      <Link
        to={SWITCH_ROUTE}
        className={`${CONTROL} max-w-xs border-[length:var(--line-hair)] border-ink`}
      >
        Cambiar de persona
      </Link>
    </main>
  )
}
