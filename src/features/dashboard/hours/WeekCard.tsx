import { useState } from 'react'
import { WEEKDAYS } from './format'
import { loadWeek, saveWeek, type Day } from './hours-api'
import { Card, CHECK, INPUT, PRIMARY, useSave } from './parts'

const fullWeek = (days: Day[]): Day[] =>
  WEEKDAYS.map((_, index) => {
    const day = days.find((item) => item.weekday === index + 1)
    return {
      weekday: index + 1,
      is_open: day?.is_open ?? false,
      opens_at: day?.opens_at ?? null,
      closes_at: day?.closes_at ?? null,
    }
  })

function WeekForm({ initial }: { initial: Day[] }) {
  const [days, setDays] = useState(() => fullWeek(initial))
  const { saving, status, run, refuse } = useSave()

  const change = (weekday: number, next: Partial<Day>) =>
    setDays((all) => all.map((day) => (day.weekday === weekday ? { ...day, ...next } : day)))

  const save = () => {
    if (days.some((day) => day.is_open && !(day.opens_at && day.closes_at))) {
      refuse('Cada día abierto necesita hora de apertura y de cierre.')
      return
    }
    void run(() => saveWeek(days), 'Horario guardado.')
  }

  return (
    <>
      {days.map((day) => {
        const name = WEEKDAYS[day.weekday - 1]
        return (
          <div key={day.weekday} className="grid grid-cols-2 items-center gap-2 sm:grid-cols-3">
            <label className={`${CHECK} col-span-2 sm:col-span-1`}>
              <input
                type="checkbox"
                aria-label={`${name} abierto`}
                checked={day.is_open}
                onChange={(event) => change(day.weekday, { is_open: event.target.checked })}
              />
              {name}
            </label>
            <input
              type="time"
              aria-label={`${name} abre`}
              disabled={!day.is_open}
              value={day.opens_at ?? ''}
              onChange={(event) => change(day.weekday, { opens_at: event.target.value })}
              className={INPUT}
            />
            <input
              type="time"
              aria-label={`${name} cierra`}
              disabled={!day.is_open}
              value={day.closes_at ?? ''}
              onChange={(event) => change(day.weekday, { closes_at: event.target.value })}
              className={INPUT}
            />
          </div>
        )
      })}
      <p className="[font:var(--text-small)] text-ink-muted">
        Un cierre anterior a la apertura es del día siguiente.
      </p>
      {status}
      <button type="button" disabled={saving} onClick={save} className={PRIMARY}>
        Guardar horario
      </button>
    </>
  )
}

export function WeekCard() {
  return (
    <Card
      id="semana"
      title="Horario semanal"
      load={loadWeek}
      forbidden="No tienes permiso para ver el horario."
    >
      {(days) => <WeekForm initial={days} />}
    </Card>
  )
}
