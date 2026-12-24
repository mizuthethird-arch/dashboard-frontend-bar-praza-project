import { useState } from 'react'
import { Card, SECONDARY, useSave } from '../hours/parts'
import { euros } from '../payments/bill-form'
import { shortDay } from '../reports/business-date'
import { createCalendar, loadMyRota } from '../rota/rota-api'
import { dayOfShift, hoursText } from '../rota/week'
import { loadMyTips } from '../tips/tips-api'
import { timeOf } from './format'

const ROW = 'flex min-h-11 flex-wrap items-center justify-between gap-3 border-b border-ink py-2'

function Calendar({ exists }: { exists: boolean }) {
  const [url, setUrl] = useState('')
  const { saving, status, run } = useSave()
  const create = () => run(async () => setUrl(await createCalendar()))
  const copy = () => run(() => navigator.clipboard.writeText(url), 'Dirección copiada.')

  if (url) {
    return (
      <div className="flex flex-col gap-3">
        <p>
          Añade esta dirección en la app de calendario de tu móvil, como calendario por suscripción.
          Solo se muestra ahora: no la compartas.
        </p>
        <code className="border-2 border-ink bg-paper p-3 [overflow-wrap:anywhere]">{url}</code>
        <button type="button" onClick={() => void copy()} className={`${SECONDARY} self-start`}>
          Copiar dirección
        </button>
        {status}
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      {exists && (
        <p>Ya tienes tus turnos en un calendario. Una dirección nueva anula la anterior.</p>
      )}
      <button
        type="button"
        disabled={saving}
        onClick={() => void create()}
        className={`${SECONDARY} self-start`}
      >
        {exists ? 'Crear otra dirección' : 'Añadir a mi calendario'}
      </button>
      {status}
    </div>
  )
}

/** The next shifts of the signed-in person, their calendar and what they got from the tips. */
export function MyShifts() {
  return (
    <>
      <Card
        id="my-shifts"
        title="Próximos turnos"
        load={loadMyRota}
        forbidden="No tienes permiso para ver tus turnos."
      >
        {({ shifts, has_calendar: exists }) => (
          <>
            {shifts.length === 0 ? (
              <p>No tienes turnos publicados.</p>
            ) : (
              <ul className="flex flex-col">
                {shifts.map((shift) => (
                  <li key={shift.id} className={ROW}>
                    <span>{shortDay(dayOfShift(shift))}</span>
                    <span className="tabular-nums">
                      {`${timeOf(shift.starts_at)}–${timeOf(shift.ends_at)} · ${shift.role}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <Calendar exists={exists} />
          </>
        )}
      </Card>
      <Card
        id="my-tips"
        title="Mis propinas"
        load={loadMyTips}
        forbidden="No tienes permiso para ver tus propinas."
      >
        {(tips) =>
          tips.length === 0 ? (
            <p>Todavía no se ha repartido ningún bote contigo.</p>
          ) : (
            <ul className="flex flex-col">
              {tips.map((tip) => (
                <li key={tip.period_start} className={ROW}>
                  <span>{`${shortDay(tip.period_start)} a ${shortDay(tip.period_end)}`}</span>
                  <span className="tabular-nums">
                    {`${hoursText(tip.hours)} · ${euros(tip.amount_cents)}`}
                  </span>
                </li>
              ))}
            </ul>
          )
        }
      </Card>
    </>
  )
}
