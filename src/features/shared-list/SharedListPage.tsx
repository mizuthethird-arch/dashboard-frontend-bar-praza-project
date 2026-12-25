import { useEffect, useState } from 'react'
import { phoneCards } from '../dashboard/phone-cards'
import { CAPTION, CELL, HEAD } from '../dashboard/stock/parts'
import { quantityText } from '../dashboard/stock/quantity'
import { loadSharedList, type SharedLine } from '../dashboard/stock/shopping-api'

const HEADINGS = ['Artículo', 'Comprar', 'Proveedor', 'Estado'] as const

type View =
  | { kind: 'loading' }
  | { kind: 'lines'; lines: SharedLine[] }
  | { kind: 'not_found' | 'expired' | 'failed' }

const MESSAGES = {
  not_found: 'Este enlace no existe. Pide uno nuevo al bar.',
  expired: 'Este enlace ha caducado. Pide uno nuevo al bar.',
}

/** The shopping list behind a share link, read only and without sign-in. The token comes in the address fragment. */
export function SharedListPage() {
  const [view, setView] = useState<View>({ kind: 'loading' })
  const [attemptNo, setAttemptNo] = useState(0)

  useEffect(() => {
    const reread = () => setAttemptNo((n) => n + 1)
    window.addEventListener('hashchange', reread)
    return () => window.removeEventListener('hashchange', reread)
  }, [])

  useEffect(() => {
    let current = true
    loadSharedList(window.location.hash.slice(1))
      .then((result) => {
        if (!current) return
        setView(typeof result === 'string' ? { kind: result } : { kind: 'lines', lines: result })
      })
      .catch(() => {
        if (current) setView({ kind: 'failed' })
      })
    return () => {
      current = false
    }
  }, [attemptNo])

  return (
    <main className="min-h-dvh bg-paper font-body text-ink [font:var(--text-body)]">
      <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8">
        <div className="flex flex-col gap-2">
          <p className={CAPTION}>Bar Praza · solo lectura</p>
          <h1 className="[font:var(--text-display-m)] uppercase">Lista de compra</h1>
        </div>
        {view.kind === 'loading' && <p>Cargando…</p>}
        {(view.kind === 'not_found' || view.kind === 'expired') && (
          <p className="font-bold">{MESSAGES[view.kind]}</p>
        )}
        {view.kind === 'failed' && (
          <div className="flex flex-col items-start gap-3">
            <p className="text-vino">No se pudo cargar la lista.</p>
            <button
              type="button"
              onClick={() => setAttemptNo((n) => n + 1)}
              className="min-h-11 border-2 border-ink px-4"
            >
              Reintentar
            </button>
          </div>
        )}
        {view.kind === 'lines' && view.lines.length === 0 && (
          <p className="font-bold">No hay nada que comprar ahora mismo.</p>
        )}
        {view.kind === 'lines' && view.lines.length > 0 && (
          <div
            role="region"
            aria-label="Artículo"
            tabIndex={0}
            className="overflow-x-auto border-2 border-ink"
          >
            <table
              {...phoneCards(HEADINGS)}
              className="w-full border-collapse [font:var(--text-small)]"
            >
              <thead>
                <tr>
                  {HEADINGS.map((heading) => (
                    <th key={heading} scope="col" className={HEAD}>
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {view.lines.map((line) => (
                  <tr key={line.name} className={line.bought ? 'bg-paper-deep' : ''}>
                    <td className={`${CELL} font-bold`}>{line.name}</td>
                    <td className={`${CELL} tabular-nums`}>
                      {quantityText(line.quantity_milli, line.unit)}
                    </td>
                    <td className={CELL}>{line.supplier_name ?? 'Sin proveedor'}</td>
                    <td className={CELL}>{line.bought ? 'Comprado' : 'Por comprar'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  )
}
