import { useEffect, useEffectEvent, useState } from 'react'
import { Navigate } from 'react-router'
import { LOGIN_ROUTE } from '../../auth/routes'
import { BlockFailure } from '../blocks'
import { SECONDARY } from '../hours/parts'
import { useResource } from '../use-resource'
import { euros } from './bill-form'
import { loadCurrentShift, type Shift } from './shift-api'
import { signedEuros } from './shift-form'
import { CloseShiftDialog, OpenShiftDialog } from './ShiftDialogs'

const FORBIDDEN = 'No tienes permiso para ver el turno.'
const MINUTE_MS = 60_000
const PILL =
  'inline-flex items-center rounded-full border-[length:var(--line-ui)] px-3 py-1 [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase'

const refunded = (cents: number) => (cents > 0 ? `−${euros(cents)}` : euros(0))

function Figures({ shift }: { shift: Shift }) {
  const { totals } = shift
  return (
    <>
      <span>{`Fondo ${euros(shift.float_cents)}`}</span>
      <span>{`Efectivo ${euros(totals.cash_cents)}`}</span>
      <span>{`Tarjeta ${euros(totals.card_terminal_cents)}`}</span>
      <span>{`Invitaciones ${euros(totals.comped_cents)}`}</span>
      <span>{`Devoluciones ${refunded(totals.cash_refunded_cents + totals.card_terminal_refunded_cents)}`}</span>
      <span>{`Efectivo esperado ${euros(shift.expected_cash_cents)}`}</span>
    </>
  )
}

/**
 * The shift of the bar under the console header: opened with a float, with the totals by method while it is
 * open, closed with the cash counted. Only for staff with shifts.manage; `refresh` loads it again after a payment.
 */
export function ShiftControl({ refresh }: { refresh: number }) {
  const shift = useResource(loadCurrentShift)
  const [dialog, setDialog] = useState<'open' | 'close' | null>(null)
  const reload = useEffectEvent(shift.reload)

  useEffect(() => {
    if (refresh > 0) reload()
  }, [refresh])

  useEffect(() => {
    const minutes = setInterval(reload, MINUTE_MS)
    return () => clearInterval(minutes)
  }, [])

  if (shift.error?.kind === 'unauthorized') return <Navigate to={LOGIN_ROUTE} replace />
  const current = shift.data

  return (
    <section
      aria-label="Turno"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b-[length:var(--line-ui)] border-ink bg-paper-deep px-4 py-3 [font:var(--text-body)]"
    >
      {shift.error && current === undefined ? (
        <BlockFailure error={shift.error} forbidden={FORBIDDEN} onRetry={shift.reload} />
      ) : current === undefined ? (
        <p>Cargando turno…</p>
      ) : current === null ? (
        <>
          <span className={`${PILL} border-ink`}>Sin turno abierto</span>
          <button type="button" onClick={() => setDialog('open')} className={SECONDARY}>
            Abrir turno
          </button>
        </>
      ) : current.status === 'open' ? (
        <>
          <span className={`${PILL} border-olive`}>Turno abierto</span>
          <Figures shift={current} />
          <button type="button" onClick={() => setDialog('close')} className={SECONDARY}>
            Cerrar turno
          </button>
        </>
      ) : (
        <>
          <span className={`${PILL} border-ink`}>Turno cerrado</span>
          <span>{`Contado ${euros(current.counted_cash_cents ?? 0)}`}</span>
          <span>{`Diferencia ${signedEuros(current.difference_cents ?? 0)}`}</span>
          {current.note && <span>{current.note}</span>}
        </>
      )}
      {dialog === 'open' && (
        <OpenShiftDialog onClose={() => setDialog(null)} onChanged={shift.reload} />
      )}
      {dialog === 'close' && current && (
        <CloseShiftDialog
          shift={current}
          onClose={() => setDialog(null)}
          onChanged={shift.reload}
        />
      )}
    </section>
  )
}
