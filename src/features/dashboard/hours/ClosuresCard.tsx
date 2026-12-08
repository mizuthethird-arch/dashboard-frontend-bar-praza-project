import { useState } from 'react'
import { dayText } from './format'
import { addClosure, loadClosures, removeClosure, type Closure } from './hours-api'
import { Card, CHECK, INPUT, LABEL, PRIMARY, SECONDARY, useSave } from './parts'

const EMPTY = { date: '', allDay: true, opensAt: '', closesAt: '', note: '' }

function Closures({ closures, reload }: { closures: Closure[]; reload: () => void }) {
  const [form, setForm] = useState(EMPTY)
  const { saving, status, run, refuse } = useSave()
  const change = (next: Partial<typeof EMPTY>) => setForm((previous) => ({ ...previous, ...next }))

  const add = () => {
    if (!form.date) return refuse('Elige la fecha del cierre.')
    if (!form.allDay && !(form.opensAt && form.closesAt)) {
      return refuse('Un horario especial necesita hora de apertura y de cierre.')
    }
    void run(async () => {
      await addClosure({
        date: form.date,
        closed_all_day: form.allDay,
        ...(!form.allDay && { opens_at: form.opensAt, closes_at: form.closesAt }),
        note: form.note.trim() || null,
      })
      setForm(EMPTY)
      reload()
    })
  }

  const remove = (id: string) =>
    void run(async () => {
      await removeClosure(id)
      reload()
    })

  return (
    <>
      {closures.length === 0 && <p>No hay cierres previstos.</p>}
      <ul className="flex flex-col gap-3">
        {closures.map((closure) => (
          <li key={closure.id} className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 break-words">
              <p className="[font:var(--text-price)]">{dayText(closure.date)}</p>
              <p className="[font:var(--text-small)]">
                {closure.closed_all_day
                  ? 'Cerrado todo el día'
                  : `${closure.opens_at} a ${closure.closes_at}`}
              </p>
              {closure.note && (
                <p className="[font:var(--text-small)] text-ink-muted">{closure.note}</p>
              )}
            </div>
            <button
              type="button"
              disabled={saving}
              aria-label={`Quitar cierre del ${dayText(closure.date)}`}
              onClick={() => remove(closure.id)}
              className={SECONDARY}
            >
              Quitar
            </button>
          </li>
        ))}
      </ul>
      <div className="grid gap-3 border-t border-ink pt-4 sm:grid-cols-2">
        <label className={LABEL}>
          Fecha
          <input
            type="date"
            value={form.date}
            onChange={(event) => change({ date: event.target.value })}
            className={INPUT}
          />
        </label>
        <label className={CHECK}>
          <input
            type="checkbox"
            checked={form.allDay}
            onChange={(event) => change({ allDay: event.target.checked })}
          />
          Cerrado todo el día
        </label>
        {!form.allDay && (
          <>
            <label className={LABEL}>
              Abre
              <input
                type="time"
                value={form.opensAt}
                onChange={(event) => change({ opensAt: event.target.value })}
                className={INPUT}
              />
            </label>
            <label className={LABEL}>
              Cierra
              <input
                type="time"
                value={form.closesAt}
                onChange={(event) => change({ closesAt: event.target.value })}
                className={INPUT}
              />
            </label>
          </>
        )}
        <label className={`${LABEL} sm:col-span-2`}>
          Nota
          <input
            value={form.note}
            maxLength={200}
            onChange={(event) => change({ note: event.target.value })}
            className={INPUT}
          />
        </label>
      </div>
      {status}
      <button type="button" disabled={saving} onClick={add} className={PRIMARY}>
        Añadir cierre
      </button>
    </>
  )
}

export function ClosuresCard() {
  return (
    <Card
      id="cierres"
      title="Cierres especiales"
      load={loadClosures}
      forbidden="No tienes permiso para ver los cierres."
    >
      {(closures, resource) => <Closures closures={closures} reload={resource.reload} />}
    </Card>
  )
}
