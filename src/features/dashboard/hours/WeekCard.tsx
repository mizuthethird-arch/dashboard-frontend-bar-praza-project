import { useState } from 'react'
import { WEEKDAYS } from './format'
import { loadWeek, saveWeek, type Day } from './hours-api'
import { Card, CHECK, INPUT, PRIMARY, SECONDARY, useSave } from './parts'

const fullWeek = (days: Day[]): Day[] =>
  WEEKDAYS.map((_, index) => {
    const day = days.find((item) => item.weekday === index + 1)
    return {
      weekday: index + 1,
      is_open: day?.is_open ?? false,
      opens_at: day?.opens_at ?? null,
      closes_at: day?.closes_at ?? null,
      second_opens_at: day?.second_opens_at ?? null,
      second_closes_at: day?.second_closes_at ?? null,
    }
  })

/** A second shift exists when its fields are not null, even while they are still empty. */
const hasSecond = (day: Day) => day.second_opens_at !== null

function problemOf(days: Day[]): string {
  const open = days.filter((day) => day.is_open)
  const second = open.filter(hasSecond)
  const times = [
    ...open.flatMap((day) => [day.opens_at, day.closes_at]),
    ...second.flatMap((day) => [day.second_opens_at, day.second_closes_at]),
  ]
  if (times.some((time) => !time)) return 'Cada turno necesita hora de apertura y de cierre.'
  const overlaps = second.some(
    (day) =>
      String(day.closes_at) <= String(day.opens_at) ||
      String(day.second_opens_at) <= String(day.closes_at),
  )
  return overlaps ? 'El segundo turno empieza después de que cierre el primero.' : ''
}

function TimeRange({
  name,
  disabled,
  opens,
  closes,
  onChange,
}: {
  name: string
  disabled: boolean
  opens: string | null
  closes: string | null
  onChange: (opens: string | null, closes: string | null) => void
}) {
  return (
    <>
      <input
        type="time"
        aria-label={`${name} abre`}
        disabled={disabled}
        value={opens ?? ''}
        onChange={(event) => onChange(event.target.value, closes)}
        className={INPUT}
      />
      <input
        type="time"
        aria-label={`${name} cierra`}
        disabled={disabled}
        value={closes ?? ''}
        onChange={(event) => onChange(opens, event.target.value)}
        className={INPUT}
      />
    </>
  )
}

function WeekForm({ initial }: { initial: Day[] }) {
  const [days, setDays] = useState(() => fullWeek(initial))
  const { saving, status, run, refuse } = useSave()

  const change = (weekday: number, next: Partial<Day>) =>
    setDays((all) => all.map((day) => (day.weekday === weekday ? { ...day, ...next } : day)))

  const save = () => {
    const problem = problemOf(days)
    if (problem) return refuse(problem)
    const sent = days.map((day) =>
      day.is_open ? day : { ...day, second_opens_at: null, second_closes_at: null },
    )
    void run(() => saveWeek(sent), 'Horario guardado.')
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
            <TimeRange
              name={name}
              disabled={!day.is_open}
              opens={day.opens_at}
              closes={day.closes_at}
              onChange={(opens_at, closes_at) => change(day.weekday, { opens_at, closes_at })}
            />
            {day.is_open && hasSecond(day) && (
              <>
                <span className="col-span-2 [font:var(--text-small)] text-ink-muted sm:col-span-1">
                  Segundo turno
                </span>
                <TimeRange
                  name={`${name} segundo turno`}
                  disabled={false}
                  opens={day.second_opens_at}
                  closes={day.second_closes_at}
                  onChange={(second_opens_at, second_closes_at) =>
                    change(day.weekday, { second_opens_at, second_closes_at })
                  }
                />
              </>
            )}
            {day.is_open && (
              <button
                type="button"
                aria-label={`${hasSecond(day) ? 'Quitar' : 'Añadir'} segundo turno el ${name}`}
                onClick={() => {
                  const empty = hasSecond(day) ? null : ''
                  change(day.weekday, { second_opens_at: empty, second_closes_at: empty })
                }}
                className={`${SECONDARY} col-span-2 sm:col-span-3`}
              >
                {hasSecond(day) ? 'Quitar segundo turno' : 'Añadir segundo turno'}
              </button>
            )}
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
